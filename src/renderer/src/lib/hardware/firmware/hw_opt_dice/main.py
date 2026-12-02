# version: 1.0.0
from machine import Pin
import random
import time

LED_PINS = (13, 14, 25, 26, 27, 32)
BUTTON_PIN = 4
ROLL_FLASHES = 8

leds = [Pin(pin, Pin.OUT, value=0) for pin in LED_PINS]
button = Pin(BUTTON_PIN, Pin.IN, Pin.PULL_UP)


def show_number(number):
    for index, led in enumerate(leds):
        led.value(1 if index < number else 0)


print("press to roll one to six")
while True:
    if button.value() == 0:
        time.sleep_ms(30)
        if button.value() == 0:
            number = 1
            for _ in range(ROLL_FLASHES):
                number = random.randint(1, 6)
                for led in leds:
                    led.value(0)
                time.sleep_ms(60)
                show_number(number)
                time.sleep_ms(60)
            number = random.randint(1, 6)
            show_number(number)
            print("dice", number)
            while button.value() == 0:
                time.sleep_ms(10)
    time.sleep_ms(20)
