# version: 1.0.0
from machine import Pin, PWM
import time

BUZZER_PIN = 18
PLAY_PIN = 4
SELECT_PIN = 27

NOTES = {"C5": 523, "D5": 587, "E5": 659, "F5": 698, "G5": 784, "A5": 880, "B5": 988, "C6": 1047}
SONGS = [
    [("C5", 180), ("E5", 180), ("G5", 180), ("C6", 360)],
    [("E5", 180), ("D5", 180), ("C5", 180), ("D5", 180), ("E5", 360)],
    [("G5", 150), ("A5", 150), ("G5", 150), ("F5", 150), ("E5", 300), ("C5", 300)],
]

buzzer = PWM(Pin(BUZZER_PIN))
buzzer.duty(0)
play_button = Pin(PLAY_PIN, Pin.IN, Pin.PULL_UP)
select_button = Pin(SELECT_PIN, Pin.IN, Pin.PULL_UP)
song_index = 0


def pressed(pin):
    if pin.value() == 1:
        return False
    time.sleep_ms(25)
    if pin.value() != 0:
        return False
    while pin.value() == 0:
        time.sleep_ms(10)
    return True


def play(song):
    for note, duration in song:
        buzzer.freq(NOTES[note])
        buzzer.duty(350)
        time.sleep_ms(duration)
        buzzer.duty(0)
        time.sleep_ms(45)


print("select one of three songs, then play")
while True:
    if pressed(select_button):
        song_index = (song_index + 1) % len(SONGS)
        print("song", song_index + 1)
    if pressed(play_button):
        print("playing", song_index + 1)
        play(SONGS[song_index])
    time.sleep_ms(20)
