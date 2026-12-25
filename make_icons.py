# Generate FocusForge PWA icons without external dependencies
import struct, zlib, os

def png(path, size):
    cx, cy = size / 2, size / 2
    r = size * 0.38
    rows = []
    for y in range(size):
        row = bytearray([0])
        for x in range(size):
            dx, dy = x - cx, y - cy
            d = (dx * dx + dy * dy) ** 0.5
            if d <= r:
                # blue gradient disc
                t = (x + y) / (2 * size)
                R = int(45 + 35 * t); G = int(110 + 30 * t); B = int(230 + 20 * t)
            else:
                R, G, B = 11, 14, 20
            # white clock hands
            if d <= r * 0.72:
                if (abs(dx) <= size * 0.016 and dy <= 0 and dy >= -r * 0.52) or \
                   (abs(dy) <= size * 0.016 and dx >= 0 and dx <= r * 0.42):
                    R, G, B = 255, 255, 255
            row.extend((R, G, B, 255))
        rows.append(bytes(row))
    def chunk(tag, data):
        c = tag + data
        return struct.pack('>I', len(data)) + c + struct.pack('>I', zlib.crc32(c) & 0xffffffff)
    raw = b''.join(rows)
    out = b'\x89PNG\r\n\x1a\n'
    out += chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 6, 0, 0, 0))
    out += chunk(b'IDAT', zlib.compress(raw, 9))
    out += chunk(b'IEND', b'')
    with open(path, 'wb') as f:
        f.write(out)
    print('WROTE', path, len(out), 'bytes')

base = os.path.dirname(os.path.abspath(__file__))
png(os.path.join(base, 'icon-192.png'), 192)
png(os.path.join(base, 'icon-512.png'), 512)
