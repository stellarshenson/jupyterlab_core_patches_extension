"""Full-screen program for the terminal CPR escape test.

Places each word by its absolute column, as Claude Code does, and draws the
screen again only when the terminal size it reads differs from the last one.
With the argument `below` it draws its first screen under the shell's lines,
and a size change erases those that are still visible.
"""

import os
import sys
import time

# The spec holds the same text. It is wider than the 80 columns of an unopened xterm.
TEXT = (
    'The newer GPU booking text is now in the project documents so the export '
    'will not remove it again'
)


def placed(line):
    """Return the line with a cursor move to the column of each word."""
    out, column = '', 1
    for word in line.split():
        out += f'\x1b[{column}G{word}'
        column += len(word) + 1
    return out


below = 'below' in sys.argv
if not below:
    # Clear the shell's lines, then print more lines than the screen holds.
    print('\x1b[2J\x1b[3J\x1b[H', end='')
    for number in range(150):
        print(placed(f'history {number} {TEXT}'))
last = None
while True:
    size = os.get_terminal_size()
    if size != last:
        home = '' if below and last is None else '\x1b[H'
        last = size
        rows = [placed(f'screen {number} {TEXT}') for number in range(8)]
        rows.append('─' * size.columns)
        print(home + ''.join(f'\x1b[2K{row}\r\n' for row in rows), end='\x1b[J', flush=True)
    time.sleep(0.1)
