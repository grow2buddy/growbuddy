# version: 1.0.0
from machine import Pin
import neopixel
import socket
import time
import home

LED_PIN = 4
BUTTON_PIN = 27
LED_COUNT = 12
PORT = 80

lights = neopixel.NeoPixel(Pin(LED_PIN), LED_COUNT)
button = Pin(BUTTON_PIN, Pin.IN, Pin.PULL_UP)
MOODS = {
    "calm": (0, 30, 60),
    "happy": (80, 40, 10),
    "curious": (20, 50, 45),
    "off": (0, 0, 0),
}


def show(mood, brightness):
    name = mood if mood in MOODS else "off"
    red, green, blue = MOODS[name]
    brightness = max(0.0, min(1.0, brightness))
    for index in range(LED_COUNT):
        lights[index] = (
            int(red * brightness),
            int(green * brightness),
            int(blue * brightness),
        )
    lights.write()


def query(path):
    result = {}
    if "?" in path:
        for pair in path.split("?", 1)[1].split("&"):
            if "=" in pair:
                key, value = pair.split("=", 1)
                result[key] = value
    return result


online = home.connect()
show("off", 0)
server = socket.socket()
server.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
server.bind(("", PORT))
server.listen(2)
server.settimeout(0.05)
requested = False
print("story light ready", home.local_ip())

while True:
    if button.value() == 0:
        time.sleep_ms(30)
        if button.value() == 0:
            if online:
                home.post({"type": "story_stop" if requested else "story_request"})
            requested = not requested
            if not requested:
                show("off", 0)
            while button.value() == 0:
                time.sleep_ms(10)
    try:
        connection, _ = server.accept()
        try:
            request = connection.recv(512).decode()
            fields = request.split("\r\n", 1)[0].split(" ")
            path = fields[1] if len(fields) > 1 else "/"
            if path.startswith("/scene"):
                values = query(path)
                try:
                    brightness = float(values.get("bright", "0.8"))
                except ValueError:
                    brightness = 0.0
                show(values.get("mood", "calm"), brightness)
                requested = True
            elif path == "/off":
                show("off", 0)
                requested = False
            connection.send("HTTP/1.1 200 OK\r\nConnection: close\r\n\r\nok")
        finally:
            connection.close()
    except OSError:
        pass
