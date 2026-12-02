# version: 1.0.0
from machine import Pin
import socket
import time
import home

PUMP_PIN = 26
PORT = 80
MIN_WATER_SECONDS = 1
MAX_WATER_SECONDS = 5
COOLDOWN_SECONDS = 30

pump = Pin(PUMP_PIN, Pin.OUT)
pump.value(1)
last_water = None


def water(seconds):
    seconds = max(MIN_WATER_SECONDS, min(MAX_WATER_SECONDS, seconds))
    pump.value(0)
    try:
        time.sleep(seconds)
    finally:
        pump.value(1)
    return seconds


home.connect()
server = socket.socket()
server.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
server.bind(("", PORT))
server.listen(2)
print("water ready", home.local_ip())

while True:
    connection, _ = server.accept()
    try:
        request = connection.recv(512).decode()
        fields = request.split("\r\n", 1)[0].split(" ")
        path = fields[1] if len(fields) > 1 else "/"
        if path.startswith("/water"):
            now = time.ticks_ms()
            if last_water is not None and time.ticks_diff(now, last_water) < COOLDOWN_SECONDS * 1000:
                connection.send("HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\n\r\ncooldown")
                continue
            seconds = 4
            if "sec=" in path:
                try:
                    seconds = int(path.split("sec=", 1)[1].split("&", 1)[0])
                except ValueError:
                    seconds = 4
            actual = water(seconds)
            last_water = time.ticks_ms()
            print("water", actual)
            connection.send("HTTP/1.1 200 OK\r\nConnection: close\r\n\r\nwatered")
        else:
            connection.send("HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\nno")
    except Exception as exc:
        pump.value(1)
        print("request error", type(exc).__name__)
    finally:
        connection.close()
