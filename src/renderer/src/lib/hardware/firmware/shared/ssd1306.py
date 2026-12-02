# version: 1.0.0
# Minimal SSD1306 I2C driver for 128x64 displays; MIT licensed example code.
import framebuf


class SSD1306_I2C:
    def __init__(self, width, height, i2c, addr=0x3C):
        if width != 128 or height != 64:
            raise ValueError("this lesson driver supports 128x64 only")
        self.width = width
        self.height = height
        self.i2c = i2c
        self.addr = addr
        self.buffer = bytearray(width * height // 8)
        self.fb = framebuf.FrameBuffer(self.buffer, width, height, framebuf.MONO_VLSB)
        self._write_commands([
            0xAE, 0xD5, 0x80, 0xA8, 0x3F, 0xD3, 0x00, 0x40,
            0x8D, 0x14, 0x20, 0x00, 0xA1, 0xC8, 0xDA, 0x12,
            0x81, 0x7F, 0xD9, 0xF1, 0xDB, 0x40, 0xA4, 0xA6, 0xAF,
        ])
        self.fill(0)
        self.show()

    def _write_commands(self, commands):
        self.i2c.writeto(self.addr, b"\x00" + bytes(commands))

    def fill(self, color):
        self.fb.fill(color)

    def text(self, text, x, y, color=1):
        self.fb.text(str(text), x, y, color)

    def show(self):
        self._write_commands([0x21, 0, self.width - 1, 0x22, 0, 7])
        self.i2c.writeto(self.addr, b"\x40" + self.buffer)

    def poweroff(self):
        self._write_commands([0xAE])

    def poweron(self):
        self._write_commands([0xAF])
