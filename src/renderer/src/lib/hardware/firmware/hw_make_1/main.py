# version: 1.0.0
import dht
import math
import time
from machine import I2C, Pin
import neopixel
from ssd1306 import SSD1306_I2C
import home

LED_PIN = 4
DHT_PIN = 15
BUTTON_PIN = 27
FOCUS_MINUTES = 25
DRY_HUMIDITY = 35

lights = neopixel.NeoPixel(Pin(LED_PIN), 12)
sensor = dht.DHT22(Pin(DHT_PIN))
i2c = I2C(0, scl=Pin(22), sda=Pin(21))
oled = SSD1306_I2C(128, 64, i2c)
button = Pin(BUTTON_PIN, Pin.IN, Pin.PULL_UP)
online = home.connect()
mode = "night"
focus_deadline = 0
temperature = 0
humidity = 0
last_sample = 0
last_screen_second = -1


def fill(color, count=12):
    for index in range(12):
        lights[index] = color if index < count else (0, 0, 0)
    lights.write()


def pressed():
    if button.value() == 1:
        return False
    time.sleep_ms(30)
    if button.value() != 0:
        return False
    while button.value() == 0:
        time.sleep_ms(10)
    return True


while True:
    now = time.ticks_ms()
    if time.ticks_diff(now, last_sample) >= 3000 or last_sample == 0:
        try:
            sensor.measure()
            temperature = sensor.temperature()
            humidity = sensor.humidity()
        except OSError:
            temperature = 0
            humidity = 0
        last_sample = now
    if mode == "night" and pressed():
        mode = "focus"
        focus_deadline = time.ticks_add(now, FOCUS_MINUTES * 60000)
        last_screen_second = -1
        if online:
            home.post({"type": "focus_start", "minutes": FOCUS_MINUTES})
    remaining = max(0, time.ticks_diff(focus_deadline, now)) if mode == "focus" else 0
    seconds = (remaining + 999) // 1000
    if mode == "focus" and remaining <= 0:
        mode = "night"
        if online:
            home.post({"type": "focus_done", "minutes": FOCUS_MINUTES})
    if seconds != last_screen_second or mode == "night":
        oled.fill(0)
        oled.text("COMPANION", 0, 0)
        oled.text("T %.1f H %.0f" % (temperature, humidity), 0, 20)
        oled.text("%02d:%02d" % (seconds // 60, seconds % 60) if mode == "focus" else mode, 0, 42)
        oled.show()
        last_screen_second = seconds
    if mode == "focus":
        fill((0, 0, 40), 3)
    elif humidity and humidity < DRY_HUMIDITY:
        fill((60, 30, 0))
    else:
        level = 18 + int(12 * (1 + math.sin(now / 900)))
        fill((0, level // 2, level))
    time.sleep_ms(80)
