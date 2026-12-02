# version: 1.0.0
import json
import socket
import time
from machine import Pin
import home

BUTTON_PIN = 27
PORT = 80
MAX_EVENTS = 20

button = Pin(BUTTON_PIN, Pin.IN, Pin.PULL_UP)
events = []
last_press = 0


def timestamp():
    n = time.localtime()
    return "%04d-%02d-%02dT%02d:%02d:%02dZ" % (n[0], n[1], n[2], n[3], n[4], n[5])


def record_event():
    event = {"deviceId": home.DEVICE_ID, "type": "button", "at": timestamp()}
    events.append(event)
    if len(events) > MAX_EVENTS:
        del events[0]
    print(json.dumps(event))


home.connect()
server = socket.socket()
server.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
server.bind(("", PORT))
server.listen(1)
server.settimeout(0.05)
print("real local event log", home.local_ip())

while True:
    now = time.ticks_ms()
    if button.value() == 0 and time.ticks_diff(now, last_press) > 400:
        record_event()
        last_press = now
    try:
        connection, _ = server.accept()
        try:
            request = connection.recv(512).decode()
            path = request.split(" ", 2)[1] if " " in request else "/"
            if path == "/events":
                body = json.dumps(events)
                connection.send("HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nConnection: close\r\n\r\n" + body)
            else:
                connection.send("HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\nno")
        finally:
            connection.close()
    except OSError:
        pass
    time.sleep_ms(20)
