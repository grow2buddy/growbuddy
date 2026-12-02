# version: 1.0.0
from machine import Pin
import neopixel
import socket
import home

LED_PIN = 4
LED_COUNT = 12
PORT = 80

lights = neopixel.NeoPixel(Pin(LED_PIN), LED_COUNT)


def fill(color):
    for index in range(LED_COUNT):
        lights[index] = color
    lights.write()


def response(connection, status, body):
    connection.send("HTTP/1.1 %s\r\nContent-Type: text/plain\r\nConnection: close\r\n\r\n%s" % (status, body))


home.connect()
fill((0, 40, 0))
server = socket.socket()
server.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
server.bind(("", PORT))
server.listen(2)
print("http ready", home.local_ip(), PORT)

while True:
    connection, _ = server.accept()
    try:
        request = connection.recv(512).decode()
        first_line = request.split("\r\n", 1)[0]
        fields = first_line.split(" ")
        path = fields[1] if len(fields) > 1 else "/"
        if path == "/alert":
            fill((70, 0, 0))
            response(connection, "200 OK", "alert")
        elif path == "/calm":
            fill((0, 40, 0))
            response(connection, "200 OK", "calm")
        else:
            response(connection, "404 Not Found", "unknown fixed action")
    except Exception as exc:
        print("request error", type(exc).__name__)
    finally:
        connection.close()
