# version: 1.0.0
from machine import Pin, PWM
import time

SERVO_PIN = 13
REED_PIN = 4
UP_ANGLE = 90
DOWN_ANGLE = 0

servo = PWM(Pin(SERVO_PIN), freq=50)
reed = Pin(REED_PIN, Pin.IN, Pin.PULL_UP)


def angle(value):
    if not 0 <= value <= 180:
        raise ValueError("servo angle must be 0 to 180")
    duty = int(26 + 102 * value / 180)
    servo.duty(duty)


angle(DOWN_ANGLE)
last_state = None
print("move the magnet and watch the flag")
while True:
    closed = reed.value() == 0
    if closed != last_state:
        angle(UP_ANGLE if closed else DOWN_ANGLE)
        last_state = closed
        time.sleep_ms(300)
        servo.duty(0)
    time.sleep_ms(100)
