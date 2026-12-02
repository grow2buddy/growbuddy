# version: 1.0.0
from machine import Pin, PWM, time_pulse_us
import time

TRIG_PIN = 5
ECHO_PIN = 18
BUZZER_PIN = 19
NEAR_CM = 28
HOLD_MS = 3000

trigger = Pin(TRIG_PIN, Pin.OUT, value=0)
echo = Pin(ECHO_PIN, Pin.IN)
buzzer = PWM(Pin(BUZZER_PIN))
buzzer.duty(0)


def distance_cm():
    trigger.value(0)
    time.sleep_us(2)
    trigger.value(1)
    time.sleep_us(10)
    trigger.value(0)
    duration = time_pulse_us(echo, 1, 30000)
    if duration < 0:
        return -1
    return duration * 0.0343 / 2


near_since = None
print("keep the Echo voltage divider connected")
while True:
    distance = distance_cm()
    print("distance", distance)
    if 0 < distance < NEAR_CM:
        if near_since is None:
            near_since = time.ticks_ms()
        elif time.ticks_diff(time.ticks_ms(), near_since) >= HOLD_MS:
            buzzer.freq(1800)
            buzzer.duty(350)
            time.sleep_ms(150)
            buzzer.duty(0)
            near_since = time.ticks_ms()
    else:
        near_since = None
    time.sleep_ms(100)
