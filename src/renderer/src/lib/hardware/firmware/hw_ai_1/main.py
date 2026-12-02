# version: 1.0.0
from machine import Pin
import neopixel
import socket
import home

LED_PIN = 4
LED_COUNT = 12
PORT = 80

lights = neopixel.NeoPixel(Pin(LED_PIN), LED_COUNT)
COLORS = {
    "red": (80, 0, 0),
    "green": (0, 70, 25),
    "blue": (10, 35, 90),
    "warm": (90, 45, 10),
    "off": (0, 0, 0),
}


def parse_query(path):
    query = {}
    if "?" in path:
        for pair in path.split("?", 1)[1].split("&"):
            if "=" in pair:
                key, value = pair.split("=", 1)
                query[key] = value
    return query


def show(name, brightness):
    color_name = name if name in COLORS else "off"
    red, green, blue = COLORS[color_name]
    brightness = max(0.0, min(1.0, brightness))
    for index in range(LED_COUNT):
        lights[index] = (
            int(red * brightness),
            int(green * brightness),
            int(blue * brightness),
        )
    lights.write()
    return color_name, brightness


home.connect()
show("off", 0)
server = socket.socket()
server.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
server.bind(("", PORT))
server.listen(2)
print("http ready", home.local_ip())

while True:
    connection, _ = server.accept()
    try:
        request = connection.recv(512).decode()
        fields = request.split("\r\n", 1)[0].split(" ")
        path = fields[1] if len(fields) > 1 else "/"
        if path.startswith("/cmd"):
            query = parse_query(path)
            try:
                brightness = float(query.get("bright", "0.3"))
            except ValueError:
                brightness = 0.0
            color, brightness = show(query.get("color", "off"), brightness)
            print("cmd", color, brightness)
            body = "%s %.2f" % (color, brightness)
            connection.send("HTTP/1.1 200 OK\r\nConnection: close\r\n\r\n" + body)
        else:
            connection.send("HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\nno")
    except Exception as exc:
        print("request error", type(exc).__name__)
    finally:
        connection.close()
