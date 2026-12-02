# version: 1.0.0
import socket
import time
from machine import Pin, SPI
from max7219 import FONT, Matrix8x8
import home

CS_PIN = 5
PORT = 80
SPEED_MS = 80
MAX_LENGTH = 32

spi = SPI(1, baudrate=10000000, sck=Pin(18), mosi=Pin(23))
display = Matrix8x8(spi, Pin(CS_PIN, Pin.OUT))
display.brightness(3)
text = "HELLO"
columns = display.text_columns(text)
offset = 0


def clean_message(raw):
    message = "".join(char for char in raw.upper() if char in FONT)
    return message[:MAX_LENGTH] or "HELLO"


home.connect()
server = socket.socket()
server.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
server.bind(("", PORT))
server.listen(1)
server.settimeout(0.05)
print("message board ready", home.local_ip())

while True:
    try:
        connection, _ = server.accept()
        try:
            request = connection.recv(512).decode()
            first_line = request.split("\r\n", 1)[0]
            if first_line.startswith("POST /msg "):
                body = request.split("\r\n\r\n", 1)[-1].strip()
                if body:
                    text = clean_message(body)
                    columns = display.text_columns(text)
                    offset = 0
                connection.send("HTTP/1.1 200 OK\r\nConnection: close\r\n\r\n" + text)
            else:
                connection.send("HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\nno")
        finally:
            connection.close()
    except OSError:
        pass
    display.draw_columns(columns, offset)
    display.show()
    offset = (offset + 1) % len(columns)
    time.sleep_ms(SPEED_MS)
