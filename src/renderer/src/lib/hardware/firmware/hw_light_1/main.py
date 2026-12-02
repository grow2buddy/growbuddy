# version: 1.0.0
from machine import ADC, Pin, PWM
import time

LED_PIN = 25
POT_PIN = 34
SPEED_MS = 6

led = PWM(Pin(LED_PIN), freq=1000)
pot = ADC(Pin(POT_PIN))
pot.atten(ADC.ATTN_11DB)
pot.width(ADC.WIDTH_12BIT)


def breathe(peak):
    for duty in range(0, peak, 8):
        led.duty(duty)
        time.sleep_ms(SPEED_MS)
    for duty in range(peak, -1, -8):
        led.duty(max(0, duty))
        time.sleep_ms(SPEED_MS)


print("turn the knob; Ctrl+C stops")
while True:
    level = pot.read()
    peak = 120 + level * 900 // 4095
    breathe(peak)
