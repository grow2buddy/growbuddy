# version: 1.0.0
from machine import I2C, Pin, PWM
import time
from ssd1306 import SSD1306_I2C

MLX_ADDRESS = 0x5A
BUZZER_PIN = 19
ALERT_C = 45
DISTANCE_NOTE = "2-5 cm surface only"

i2c = I2C(0, scl=Pin(22), sda=Pin(21), freq=100000)
if MLX_ADDRESS not in i2c.scan():
    raise OSError("MLX90614 not found at 0x5a")
oled = SSD1306_I2C(128, 64, i2c)
buzzer = PWM(Pin(BUZZER_PIN))
buzzer.duty(0)


def object_temperature():
    i2c.writeto(MLX_ADDRESS, b"\x07", False)
    data = i2c.readfrom(MLX_ADDRESS, 3)
    raw = data[0] | (data[1] << 8)
    if raw == 0 or raw == 0xFFFF:
        raise OSError("invalid temperature reading")
    return raw * 0.02 - 273.15


print("surface temperature only; not a medical thermometer")
while True:
    try:
        temperature = object_temperature()
        oled.fill(0)
        oled.text("SURFACE TEMP", 0, 0)
        oled.text("%.1f C" % temperature, 0, 22)
        oled.text(DISTANCE_NOTE, 0, 46)
        oled.show()
        print("object C", temperature)
        if temperature > ALERT_C:
            buzzer.freq(1600)
            buzzer.duty(250)
            time.sleep_ms(120)
            buzzer.duty(0)
    except OSError as exc:
        print(exc)
        buzzer.duty(0)
    time.sleep(1)
