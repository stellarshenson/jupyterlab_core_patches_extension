import type { JupyterFrontEnd } from '@jupyterlab/application';
import type { IRecentsManager } from '@jupyterlab/docmanager';
import type { ISettingRegistry } from '@jupyterlab/settingregistry';

import plugin, {
  installReopenLabelFix,
  MAX_NAME_LENGTH,
  PATCH_MARKER,
  REOPEN_COMMAND_ID,
  shortenReopenLabel,
  SWITCH_KEY
} from '../fixes/reopen-label';

// The build's tsconfig carries only the jest globals; require reads the
// shipped schema without pulling in the Node type package.
declare function require(id: string): any;

/**
 * A nested path whose file name fits within the 48-character cap.
 */
const NESTED_PATH = 'private/a/b/file.pdf';

/**
 * A file name of exactly MAX_NAME_LENGTH characters with an extension.
 */
const EXACT_NAME = `${'a'.repeat(MAX_NAME_LENGTH - 4)}.txt`;

/**
 * A file name one character over the cap.
 */
const JUST_OVER_NAME = `${'b'.repeat(MAX_NAME_LENGTH - 3)}.txt`;

/**
 * A file name well over the cap, matching the Galata fixture.
 */
const LONG_NAME =
  'this-is-a-very-long-file-name-that-stretches-the-tab-context-menu.txt';

/**
 * A command registry stand-in whose stock label answers the Reopen command
 * with the given label and every other command with a prefixed stock label.
 */
function createCommands(reopenLabel: string): {
  commands: any;
  original: jest.Mock;
} {
  const original = jest.fn((id: string, _args?: any) =>
    id === REOPEN_COMMAND_ID ? reopenLabel : `stock:${id}`
  );
  return { commands: { label: original }, original };
}

/**
 * A recents manager stand-in holding one closed document at the given path.
 */
function recentsWith(path: string): IRecentsManager {
  return {
    recentlyClosed: [{ path }]
  } as unknown as IRecentsManager;
}

/**
 * A settings registry stub whose switch key reads the given value.
 */
function createRegistry(enabled: boolean): ISettingRegistry {
  return {
    load: async () => ({
      get: () => ({ composite: enabled })
    })
  } as unknown as ISettingRegistry;
}

/**
 * True when a string carries a lone surrogate half, which raw UTF-16 slicing
 * leaves at an astral character boundary.
 */
function hasLoneSurrogate(value: string): boolean {
  return Array.from(value).some(char => {
    const code = char.charCodeAt(0);
    return char.length === 1 && code >= 0xd800 && code <= 0xdfff;
  });
}

describe('shortenReopenLabel', () => {
  it('returns the file name only for a nested path', () => {
    expect(shortenReopenLabel(NESTED_PATH)).toBe('file.pdf');
  });

  it('keeps a file name of exactly MAX_NAME_LENGTH characters whole', () => {
    expect(EXACT_NAME).toHaveLength(MAX_NAME_LENGTH);
    expect(shortenReopenLabel(EXACT_NAME)).toBe(EXACT_NAME);
  });

  it('shortens a name one character over the cap to exactly MAX_NAME_LENGTH', () => {
    const shortened = shortenReopenLabel(JUST_OVER_NAME);

    expect(JUST_OVER_NAME).toHaveLength(MAX_NAME_LENGTH + 1);
    expect(shortened).toHaveLength(MAX_NAME_LENGTH);
    expect(shortened).toContain('…');
    expect(shortened.endsWith('.txt')).toBe(true);
  });

  it('middle-shortens a long name to exactly MAX_NAME_LENGTH and keeps the extension', () => {
    const shortened = shortenReopenLabel(LONG_NAME);

    expect(LONG_NAME.length).toBeGreaterThan(MAX_NAME_LENGTH);
    expect(shortened).toHaveLength(MAX_NAME_LENGTH);
    expect(shortened).toBe('this-is-a-very-long-file…he-tab-context-menu.txt');
    expect(shortened).toContain('…');
    expect(shortened.endsWith('.txt')).toBe(true);
  });

  it('shortens a path-less name by the same rule', () => {
    expect(shortenReopenLabel('file.pdf')).toBe('file.pdf');
    expect(shortenReopenLabel(LONG_NAME)).toBe(
      shortenReopenLabel(`private/a/b/${LONG_NAME}`)
    );
  });

  it('never returns a directory segment', () => {
    expect(shortenReopenLabel(NESTED_PATH)).not.toContain('/');
    expect(shortenReopenLabel(`private/a/b/${LONG_NAME}`)).not.toContain('/');
  });

  it('does not split an emoji at the head cut boundary', () => {
    const name = `${'a'.repeat(23)}🚀${'b'.repeat(30)}.txt`;
    const shortened = shortenReopenLabel(name);

    expect(shortened).toBe(`${'a'.repeat(23)}🚀…${'b'.repeat(19)}.txt`);
    expect(Array.from(shortened)).toHaveLength(MAX_NAME_LENGTH);
    expect(hasLoneSurrogate(shortened)).toBe(false);
  });

  it('does not split an emoji at the tail cut boundary', () => {
    const name = `${'a'.repeat(30)}🚀${'b'.repeat(18)}.txt`;
    const shortened = shortenReopenLabel(name);

    expect(shortened).toBe(`${'a'.repeat(24)}…🚀${'b'.repeat(18)}.txt`);
    expect(Array.from(shortened)).toHaveLength(MAX_NAME_LENGTH);
    expect(hasLoneSurrogate(shortened)).toBe(false);
  });

  it('returns a 29-code-point emoji name whole', () => {
    const name = `${'🚀'.repeat(25)}.txt`;
    const shortened = shortenReopenLabel(name);

    expect(shortened).toBe(name);
    expect(Array.from(shortened)).toHaveLength(29);
    expect(shortened).not.toContain('\uFFFD');
    expect(hasLoneSurrogate(shortened)).toBe(false);
  });
});

describe('installReopenLabelFix', () => {
  it('replaces the trailing nested path with the shortened file name', () => {
    const { commands, original } = createCommands(`Reopen ${NESTED_PATH}`);
    const recents = recentsWith(NESTED_PATH);

    expect(installReopenLabelFix(commands, recents)).toBe(true);

    expect(commands[PATCH_MARKER]).toBe(true);
    expect(commands.label(REOPEN_COMMAND_ID)).toBe('Reopen file.pdf');
    expect(original).toHaveBeenCalledTimes(1);
  });

  it('keeps the stock prefix and shortens a long trailing path', () => {
    const { commands } = createCommands(`Reopen private/a/b/${LONG_NAME}`);
    installReopenLabelFix(commands, recentsWith(`private/a/b/${LONG_NAME}`));

    expect(commands.label(REOPEN_COMMAND_ID)).toBe(
      'Reopen this-is-a-very-long-file…he-tab-context-menu.txt'
    );
  });

  it('keeps a translated prefix', () => {
    const { commands } = createCommands(`Öffnen ${NESTED_PATH}`);
    installReopenLabelFix(commands, recentsWith(NESTED_PATH));

    expect(commands.label(REOPEN_COMMAND_ID)).toBe('Öffnen file.pdf');
  });

  it('leaves other command ids and their arguments stock', () => {
    const { commands, original } = createCommands(`Reopen ${NESTED_PATH}`);
    const args = { title: 'other' };
    installReopenLabelFix(commands, recentsWith(NESTED_PATH));

    expect(commands.label('other:command', args)).toBe('stock:other:command');
    expect(original).toHaveBeenLastCalledWith('other:command', args);
  });

  it('leaves the no-recents label stock', () => {
    const { commands } = createCommands('Reopen Closed Document');
    installReopenLabelFix(commands, {
      recentlyClosed: []
    } as unknown as IRecentsManager);

    expect(commands.label(REOPEN_COMMAND_ID)).toBe('Reopen Closed Document');
  });

  it('leaves the label stock when the recents manager is missing', () => {
    const { commands } = createCommands(`Reopen ${NESTED_PATH}`);
    installReopenLabelFix(commands, null);

    expect(commands.label(REOPEN_COMMAND_ID)).toBe(`Reopen ${NESTED_PATH}`);
  });

  it('leaves the label stock when the last closed path is empty or not a string', () => {
    for (const recent of [{ path: '' }, {}, { path: 7 }]) {
      const { commands } = createCommands(`Reopen ${NESTED_PATH}`);
      installReopenLabelFix(commands, {
        recentlyClosed: [recent]
      } as unknown as IRecentsManager);

      expect(commands.label(REOPEN_COMMAND_ID)).toBe(`Reopen ${NESTED_PATH}`);
    }
  });

  it('leaves a label that does not end with the path unchanged', () => {
    const { commands } = createCommands('Reopen other/file.pdf');
    installReopenLabelFix(commands, recentsWith(NESTED_PATH));

    expect(commands.label(REOPEN_COMMAND_ID)).toBe('Reopen other/file.pdf');
  });

  it('does not wrap twice on a second install', () => {
    const { commands, original } = createCommands(`Reopen ${NESTED_PATH}`);
    const recents = recentsWith(NESTED_PATH);

    expect(installReopenLabelFix(commands, recents)).toBe(true);
    const wrapped = commands.label;
    expect(installReopenLabelFix(commands, recents)).toBe(false);

    expect(commands.label).toBe(wrapped);
    expect(commands.label(REOPEN_COMMAND_ID)).toBe('Reopen file.pdf');
    expect(original).toHaveBeenCalledTimes(1);
  });
});

describe('reopen label switch', () => {
  it('registers the switch with default true', () => {
    const schema = require('../../schema/plugin.json');

    expect(schema.properties[SWITCH_KEY]).toBeDefined();
    expect(schema.properties[SWITCH_KEY].type).toBe('boolean');
    expect(schema.properties[SWITCH_KEY].default).toBe(true);
  });
});

describe('reopen label plugin', () => {
  it('leaves commands.label untouched when the switch is off', async () => {
    const { commands } = createCommands(`Reopen ${NESTED_PATH}`);
    const original = commands.label;

    await plugin.activate!(
      { commands } as unknown as JupyterFrontEnd,
      createRegistry(false),
      recentsWith(NESTED_PATH)
    );

    expect(commands.label).toBe(original);
    expect(commands[PATCH_MARKER]).toBeUndefined();
  });

  it('is a no-op when the marker is already set', async () => {
    const { commands } = createCommands(`Reopen ${NESTED_PATH}`);
    commands[PATCH_MARKER] = true;
    const original = commands.label;

    await plugin.activate!(
      { commands } as unknown as JupyterFrontEnd,
      createRegistry(true),
      recentsWith(NESTED_PATH)
    );

    expect(commands.label).toBe(original);
    expect(commands.label(REOPEN_COMMAND_ID)).toBe(`Reopen ${NESTED_PATH}`);
  });

  it('wraps commands.label when the switch is on', async () => {
    const { commands } = createCommands(`Reopen ${NESTED_PATH}`);

    await plugin.activate!(
      { commands } as unknown as JupyterFrontEnd,
      createRegistry(true),
      recentsWith(NESTED_PATH)
    );

    expect(commands[PATCH_MARKER]).toBe(true);
    expect(commands.label(REOPEN_COMMAND_ID)).toBe('Reopen file.pdf');
  });
});
