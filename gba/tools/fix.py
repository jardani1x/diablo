"""Fills in the header checksum and pads the cartridge to a whole number of blocks."""
import sys
p = sys.argv[1]; b = bytearray(open(p, 'rb').read()); b[0xBD] = (-(sum(b[0xA0:0xBD]) + 0x19)) & 255
b += b'\xff' * (-len(b) % 1024); open(p, 'wb').write(b); print(f'{p}: {len(b) / 1048576:.2f} MB of 32')
