# version: 1.0.0
# Requires a MicroPython ESP32-CAM build that provides the camera module.
import camera
import time
from machine import Pin

BUTTON_PIN = 13
PHOTO_PATH = "last-doorbell.jpg"

button = Pin(BUTTON_PIN, Pin.IN, Pin.PULL_UP)


def take_photo():
    camera.init(0, format=camera.JPEG, framesize=camera.FRAME_VGA)
    try:
        time.sleep_ms(300)
        image = camera.capture()
        if not image:
            raise OSError("camera returned no image")
        with open(PHOTO_PATH, "wb") as output:
            output.write(image)
        print("saved", PHOTO_PATH, len(image))
    finally:
        camera.deinit()


print("local camera only; press to save one JPEG in device flash")
while True:
    if button.value() == 0:
        time.sleep_ms(40)
        if button.value() == 0:
            try:
                take_photo()
                print("download with Thonny; no cloud upload")
            except Exception as exc:
                print("camera error", type(exc).__name__)
                try:
                    camera.deinit()
                except Exception:
                    pass
            while button.value() == 0:
                time.sleep_ms(10)
    time.sleep_ms(30)
