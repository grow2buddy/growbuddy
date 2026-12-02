# version: 1.0.0
from machine import Pin
import math
import neopixel
import time

LED_PIN = 4
LED_COUNT = 12
FRAME_MS = 40
MAX_CHANNEL = 75

lights = neopixel.NeoPixel(Pin(LED_PIN), LED_COUNT)


def rainbow(hue, brightness):
    red = int((math.sin(hue * math.pi * 2) * 0.5 + 0.5) * brightness * MAX_CHANNEL)
    green = int((math.sin(hue * math.pi * 2 + 2.094) * 0.5 + 0.5) * brightness * MAX_CHANNEL)
    blue = int((math.sin(hue * math.pi * 2 + 4.188) * 0.5 + 0.5) * brightness * MAX_CHANNEL)
    return red, green, blue


frame = 0
while True:
    breath = 0.35 + 0.65 * (math.sin(frame * 0.025) * 0.5 + 0.5)
    for index in range(LED_COUNT):
        hue = (frame * 0.002 + index / LED_COUNT) % 1.0
        lights[index] = rainbow(hue, breath)
    lights.write()
    frame += 1
    time.sleep_ms(FRAME_MS)
