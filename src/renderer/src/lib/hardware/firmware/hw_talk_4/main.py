# version: 1.0.0
from machine import ADC, Pin
import neopixel
import time

MIC_PIN = 34
LED_PIN = 4
LED_COUNT = 12
QUIET_LEVEL = 1800
LOUD_LEVEL = 3000

lights = neopixel.NeoPixel(Pin(LED_PIN), LED_COUNT)
microphone = ADC(Pin(MIC_PIN))
microphone.atten(ADC.ATTN_11DB)
microphone.width(ADC.WIDTH_12BIT)


def fill(color):
    for index in range(LED_COUNT):
        lights[index] = color
    lights.write()


def peak_reading():
    peak = 0
    for _ in range(30):
        value = microphone.read()
        if value > peak:
            peak = value
        time.sleep_ms(2)
    return peak


print("measure quiet, speech and loud sound before tuning")
while True:
    peak = peak_reading()
    print("peak", peak)
    if peak < QUIET_LEVEL:
        fill((0, 40, 0))
    elif peak < LOUD_LEVEL:
        fill((60, 40, 0))
    else:
        fill((80, 0, 0))
    time.sleep_ms(80)
