# version: 1.0.0
import time
from machine import I2C, Pin, SPI
from mfrc522 import MFRC522
from ssd1306 import SSD1306_I2C
import home

SPI_ID = 1
CS_PIN = 5
RST_PIN = 27

spi = SPI(SPI_ID, baudrate=1000000, sck=Pin(18), mosi=Pin(23), miso=Pin(19))
reader = MFRC522(spi, Pin(5, Pin.OUT), Pin(RST_PIN, Pin.OUT))
i2c = I2C(0, scl=Pin(22), sda=Pin(21))
oled = SSD1306_I2C(128, 64, i2c)
NAMES = {}
last_card = ""
last_seen = 0


def show(line1, line2=""):
    oled.fill(0)
    oled.text("CARD CHECK-IN", 0, 0)
    oled.text(line1, 0, 24)
    oled.text(line2, 0, 42)
    oled.show()


online = home.connect()
show("tap a card")
print("tap a card; only UID is sent")
while True:
    status, _ = reader.request(reader.REQIDL)
    if status == reader.OK:
        status, uid = reader.anticoll()
        if status == reader.OK:
            card = "".join("%02X" % value for value in uid)
            now = time.ticks_ms()
            if card != last_card or time.ticks_diff(now, last_seen) > 1500:
                print("CARD", card)
                print("HI", NAMES.get(card, "guest"))
                show("GUEST" if card not in NAMES else "WELCOME", card[:16])
                if online:
                    home.post({"type": "checkin", "uid": card})
                last_card = card
                last_seen = now
    time.sleep_ms(100)
