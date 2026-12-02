# version: 1.0.0
from machine import Pin, PWM
import time

BUZZER_PIN = 18
BUTTON_PIN = 4
LONG_PRESS_MS = 2000
TIMER_SECONDS = 180

NOTES = {"C5": 523, "D5": 587, "E5": 659, "G5": 784, "A5": 880, "C6": 1047}
SONG = [
    ("C5", 200), ("E5", 200), ("G5", 200), ("C6", 400),
    ("G5", 200), ("E5", 200), ("C5", 400),
]

buzzer = PWM(Pin(BUZZER_PIN))
buzzer.duty(0)
button = Pin(BUTTON_PIN, Pin.IN, Pin.PULL_UP)


def play():
    for note, duration in SONG:
        buzzer.freq(NOTES[note])
        buzzer.duty(400)
        time.sleep_ms(duration)
        buzzer.duty(0)
        time.sleep_ms(40)


def pressed():
    if button.value() == 1:
        return False
    time.sleep_ms(25)
    return button.value() == 0


print("short press: song; hold two seconds: breakfast timer")
while True:
    if pressed():
        started = time.ticks_ms()
        while button.value() == 0:
            time.sleep_ms(10)
        held = time.ticks_diff(time.ticks_ms(), started)
        if held >= LONG_PRESS_MS:
            print("timer started", TIMER_SECONDS)
            time.sleep(TIMER_SECONDS)
            for _ in range(3):
                play()
        else:
            play()
    time.sleep_ms(20)
