# version: 1.0.0
from machine import Pin
import socket
import home

LED_PIN = 25
PORT = 80
ALLOWED_ACTIONS = ("announce", "light", "record")

led = Pin(LED_PIN, Pin.OUT, value=0)
record_count = 0


def apply_fixed_action(name):
    global record_count
    if name not in ALLOWED_ACTIONS:
        return False
    if name == "light":
        led.value(0 if led.value() else 1)
    elif name == "record":
        record_count += 1
        print("local record", record_count)
    else:
        print("announcement acknowledged; app performs TTS")
    return True


home.connect()
server = socket.socket()
server.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
server.bind(("", PORT))
server.listen(2)
print("fixed rule executor ready", home.local_ip())

while True:
    connection, _ = server.accept()
    try:
        request = connection.recv(512).decode()
        fields = request.split("\r\n", 1)[0].split(" ")
        path = fields[1] if len(fields) > 1 else "/"
        action = ""
        if path.startswith("/action?"):
            for pair in path.split("?", 1)[1].split("&"):
                if pair.startswith("name="):
                    action = pair.split("=", 1)[1]
        if apply_fixed_action(action):
            connection.send("HTTP/1.1 200 OK\r\nConnection: close\r\n\r\n" + action)
        else:
            connection.send("HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\nrejected")
    except Exception as exc:
        print("request error", type(exc).__name__)
    finally:
        connection.close()
