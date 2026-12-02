# version: 1.0.0
import time
from machine import Pin
import home

PIR_PIN = 27
WARMUP_SECONDS = 60
COOLDOWN_SECONDS = 15

sensor = Pin(PIR_PIN, Pin.IN)
online = home.connect()
print("PIR warming up; keep the camera aimed only at your home")
time.sleep(WARMUP_SECONDS)
print("pir ready")
last_motion = None

while True:
    if sensor.value() == 1:
        now = time.ticks_ms()
        if last_motion is None or time.ticks_diff(now, last_motion) >= COOLDOWN_SECONDS * 1000:
            print("motion")
            if online:
                sent = home.post({"type": "door_motion"})
                if not sent:
                    online = home.connect(3)
            last_motion = now
    time.sleep_ms(200)
