# version: 1.0.0
from machine import Pin
import time

BUTTON_PIN = 27
ONBOARD_LED_PIN = 2
DEMO_SECONDS = 180

button = Pin(BUTTON_PIN, Pin.IN, Pin.PULL_UP)
led = Pin(ONBOARD_LED_PIN, Pin.OUT, value=0)
running = False
deadline = 0
last_reported = -1


def pressed():
    if button.value() == 1:
        return False
    time.sleep_ms(30)
    if button.value() != 0:
        return False
    while button.value() == 0:
        time.sleep_ms(10)
    return True


print("optional demo timer: press to start", DEMO_SECONDS)
while True:
    if not running and pressed():
        running = True
        deadline = time.ticks_add(time.ticks_ms(), DEMO_SECONDS * 1000)
        led.value(1)
        last_reported = -1
        print("demo started")
    if running:
        remaining_ms = time.ticks_diff(deadline, time.ticks_ms())
        seconds = max(0, (remaining_ms + 999) // 1000)
        if seconds != last_reported:
            print("seconds left", seconds)
            last_reported = seconds
        if remaining_ms <= 0:
            running = False
            led.value(0)
            print("demo time complete")
    time.sleep_ms(50)
