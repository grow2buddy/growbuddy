# version: 1.0.0
# Small MFRC522 UID reader. Mifare data blocks are intentionally not accessed.
import time


class MFRC522:
    REQIDL = 0x26
    OK = 0
    NOTAGERR = 1
    ERR = 2

    def __init__(self, spi, cs, rst):
        self.spi = spi
        self.cs = cs
        self.rst = rst
        self.cs.value(1)
        self.rst.value(1)
        self.reset()
        self._write(0x2A, 0x8D)
        self._write(0x2B, 0x3E)
        self._write(0x2D, 30)
        self._write(0x2C, 0)
        self._write(0x11, 0x3D)
        self.antenna_on()

    def reset(self):
        self.rst.value(0)
        time.sleep_ms(20)
        self.rst.value(1)
        time.sleep_ms(50)
        self._write(0x01, 0x0F)
        time.sleep_ms(50)

    def _read(self, register):
        self.cs.value(0)
        self.spi.write(bytearray([((register << 1) & 0x7E) | 0x80]))
        value = self.spi.read(1, 0)[0]
        self.cs.value(1)
        return value

    def _write(self, register, value):
        self.cs.value(0)
        self.spi.write(bytearray([(register << 1) & 0x7E, value & 0xFF]))
        self.cs.value(1)

    def _set_bits(self, register, mask):
        self._write(register, self._read(register) | mask)

    def _clear_bits(self, register, mask):
        self._write(register, self._read(register) & (~mask & 0xFF))

    def antenna_on(self):
        if not (self._read(0x14) & 0x03):
            self._set_bits(0x14, 0x03)

    def _transceive(self, send, wait_irq=0x30):
        self._write(0x01, 0x00)
        self._write(0x04, 0x00)
        self._set_bits(0x0A, 0x80)
        self._write(0x09, 0x00)
        self._clear_bits(0x0D, 0x80)
        for value in send:
            self._write(0x09, value)
        self._write(0x01, 0x0C)
        self._set_bits(0x0D, 0x80)
        for _ in range(2000):
            irq = self._read(0x04)
            if irq & wait_irq:
                break
            if irq & 0x01:
                return self.ERR, []
        else:
            return self.ERR, []
        self._clear_bits(0x0D, 0x80)
        if self._read(0x06) & 0x1B:
            return self.ERR, []
        count = self._read(0x0A)
        return self.OK, [self._read(0x09) for _ in range(count)]

    def request(self, mode=REQIDL):
        self._write(0x0D, 0x07)
        status, _ = self._transceive([mode], 0x30)
        if status != self.OK or not (self._read(0x04) & 0x10):
            return self.NOTAGERR, 0
        return self.OK, 16

    def anticoll(self):
        self._write(0x0D, 0x00)
        status, data = self._transceive([0x93, 0x20], 0x30)
        if status != self.OK or len(data) != 5:
            return self.ERR, []
        checksum = 0
        for value in data[:4]:
            checksum ^= value
        if checksum != data[4]:
            return self.ERR, []
        return self.OK, data[:4]
