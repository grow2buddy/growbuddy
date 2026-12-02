# version: 1.0.0
from machine import I2C, Pin
import time
from ssd1306 import SSD1306_I2C

DT_PIN = 16
SCK_PIN = 17
TARE_PIN = 27
OFFSET = 0
SCALE = 1.0
SAMPLES = 8


class HX711:
    def __init__(self, dt, sck):
        self.dt = Pin(dt, Pin.IN)
        self.sck = Pin(sck, Pin.OUT, value=0)

    def ready(self, timeout_ms=1000):
        started = time.ticks_ms()
        while self.dt.value() == 1:
            if time.ticks_diff(time.ticks_ms(), started) > timeout_ms:
                return False
            time.sleep_ms(1)
        return True

    def read(self):
        if not self.ready():
            raise OSError("HX711 not ready")
        value = 0
        for _ in range(24):
            self.sck.value(1)
            value = (value << 1) | self.dt.value()
            self.sck.value(0)
        self.sck.value(1)
        time.sleep_us(2)
        self.sck.value(0)
        if value & 0x800000:
            value -= 1 << 24
        return value


hx = HX711(DT_PIN, SCK_PIN)
tare = Pin(TARE_PIN, Pin.IN, Pin.PULL_UP)
i2c = I2C(0, scl=Pin(22), sda=Pin(21))
oled = SSD1306_I2C(128, 64, i2c)
zero = OFFSET


def average_raw():
    total = 0
    for _ in range(SAMPLES):
        total += hx.read()
        time.sleep_ms(15)
    return total // SAMPLES


def show(message, grams=None):
    oled.fill(0)
    oled.text("KITCHEN SCALE", 0, 0)
    oled.text(message, 0, 20)
    if grams is not None:
        oled.text("%.1f g" % grams, 0, 40)
    oled.show()


if SCALE == 0:
    raise ValueError("SCALE must not be zero")
show("calibrate first")
while True:
    try:
        if tare.value() == 0:
            time.sleep_ms(30)
            if tare.value() == 0:
                zero = average_raw()
                show("tared", 0)
                while tare.value() == 0:
                    time.sleep_ms(10)
        raw = average_raw()
        grams = (raw - zero) / SCALE
        print("raw", raw, "grams", round(grams, 1))
        show("press to tare", grams)
    except OSError as exc:
        print(exc)
        show("HX711 not ready")
        time.sleep(1)
    time.sleep_ms(400)
