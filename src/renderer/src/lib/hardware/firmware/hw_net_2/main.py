# version: 1.0.0
import time
from machine import I2C, Pin
from ssd1306 import SSD1306_I2C
import home

BUTTON_PIN = 4
FOCUS_MINUTES = 25

button = Pin(BUTTON_PIN, Pin.IN, Pin.PULL_UP)
i2c = I2C(0, scl=Pin(22), sda=Pin(21))
oled = SSD1306_I2C(128, 64, i2c)
online = home.connect()
running = False
deadline = 0
last_second = -1


def show(title, subtitle=""):
    oled.fill(0)
    oled.text(title, 0, 16)
    oled.text(subtitle, 0, 40)
    oled.show()


def button_pressed():
    if button.value() == 1:
        return False
    time.sleep_ms(30)
    if button.value() != 0:
        return False
    while button.value() == 0:
        time.sleep_ms(10)
    return True


show("READY", "press to focus")
while True:
    if not running and button_pressed():
        running = True
        deadline = time.ticks_add(time.ticks_ms(), FOCUS_MINUTES * 60000)
        last_second = -1
        if online:
            home.post({"type": "focus_start", "minutes": FOCUS_MINUTES})
    if running:
        remaining_ms = time.ticks_diff(deadline, time.ticks_ms())
        seconds = max(0, (remaining_ms + 999) // 1000)
        if seconds != last_second:
            show("FOCUS", "%02d:%02d" % (seconds // 60, seconds % 60))
            last_second = seconds
        if remaining_ms <= 0:
            running = False
            show("DONE", "stand up!")
            if online:
                home.post({"type": "focus_done", "minutes": FOCUS_MINUTES})
            time.sleep(3)
            show("READY", "press to focus")
    time.sleep_ms(30)
