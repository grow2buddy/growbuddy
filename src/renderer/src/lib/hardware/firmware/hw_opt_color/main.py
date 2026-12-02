# version: 1.0.0
from machine import I2C, Pin
import neopixel
import time

TCS_ADDRESS = 0x29
LED_PIN = 4
LED_COUNT = 12
MIN_CLEAR = 40

i2c = I2C(0, scl=Pin(22), sda=Pin(21), freq=400000)
if TCS_ADDRESS not in i2c.scan():
    raise OSError("TCS34725 not found at 0x29")
i2c.writeto_mem(TCS_ADDRESS, 0x80 | 0x00, b"\x03")
i2c.writeto_mem(TCS_ADDRESS, 0x80 | 0x01, b"\xD5")
lights = neopixel.NeoPixel(Pin(LED_PIN), LED_COUNT)


def read_channels():
    data = i2c.readfrom_mem(TCS_ADDRESS, 0x80 | 0x20 | 0x14, 8)
    clear = data[0] | (data[1] << 8)
    red = data[2] | (data[3] << 8)
    green = data[4] | (data[5] << 8)
    blue = data[6] | (data[7] << 8)
    return red, green, blue, clear


def fill(color):
    for index in range(LED_COUNT):
        lights[index] = color
    lights.write()


def dominant(red, green, blue, clear):
    total = red + green + blue
    if clear < MIN_CLEAR or total == 0:
        return "unknown"
    r = red / total
    g = green / total
    b = blue / total
    if max(r, g, b) - sorted((r, g, b))[1] < 0.06:
        return "unknown"
    if r == max(r, g, b):
        return "red"
    if g == max(r, g, b):
        return "green"
    return "blue"


while True:
    red, green, blue, clear = read_channels()
    name = dominant(red, green, blue, clear)
    colors = {"red": (60, 0, 0), "green": (0, 60, 0), "blue": (0, 0, 60), "unknown": (0, 0, 0)}
    fill(colors[name])
    print("color", name, red, green, blue, clear)
    time.sleep_ms(250)
