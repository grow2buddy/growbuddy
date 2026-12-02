# version: 1.0.0
from machine import I2C, Pin
import time

MPU_ADDRESS = 0x68
LED_PINS = (25, 26, 27, 32)
TILT_THRESHOLD = 2000

i2c = I2C(0, scl=Pin(22), sda=Pin(21), freq=400000)
if MPU_ADDRESS not in i2c.scan():
    raise OSError("MPU6050 not found at 0x68")
i2c.writeto_mem(MPU_ADDRESS, 0x6B, b"\x00")
time.sleep_ms(100)
leds = [Pin(pin, Pin.OUT, value=0) for pin in LED_PINS]


def signed(high, low):
    value = (high << 8) | low
    return value - 65536 if value & 0x8000 else value


def acceleration():
    data = i2c.readfrom_mem(MPU_ADDRESS, 0x3B, 6)
    return signed(data[0], data[1]), signed(data[2], data[3]), signed(data[4], data[5])


print("left right forward back indicators")
while True:
    ax, ay, az = acceleration()
    leds[0].value(1 if ax > TILT_THRESHOLD else 0)
    leds[1].value(1 if ax < -TILT_THRESHOLD else 0)
    leds[2].value(1 if ay > TILT_THRESHOLD else 0)
    leds[3].value(1 if ay < -TILT_THRESHOLD else 0)
    print("accel", ax, ay, az)
    time.sleep_ms(100)
