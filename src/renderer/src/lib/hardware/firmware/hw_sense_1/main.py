# version: 1.0.0
import dht
import time
from machine import I2C, Pin
from ssd1306 import SSD1306_I2C

DHT_PIN = 4
REFRESH_SECONDS = 3

sensor = dht.DHT22(Pin(DHT_PIN))
i2c = I2C(0, scl=Pin(22), sda=Pin(21), freq=400000)
oled = SSD1306_I2C(128, 64, i2c)


def tip(temperature, humidity):
    if humidity < 35:
        return "dry - drink water"
    if humidity > 70:
        return "wet - ventilate"
    if temperature > 28:
        return "warm"
    if temperature < 18:
        return "cool"
    return "comfy"


def show_sensor_error():
    oled.fill(0)
    oled.text("HOME WEATHER", 0, 0)
    oled.text("sensor error", 0, 24)
    oled.show()


print("I2C addresses", i2c.scan())
while True:
    try:
        sensor.measure()
        temperature = sensor.temperature()
        humidity = sensor.humidity()
        oled.fill(0)
        oled.text("HOME WEATHER", 0, 0)
        oled.text("T: %.1f C" % temperature, 0, 20)
        oled.text("H: %.1f %%" % humidity, 0, 34)
        oled.text(tip(temperature, humidity), 0, 50)
        oled.show()
        print("climate", temperature, humidity)
    except OSError:
        show_sensor_error()
    time.sleep(REFRESH_SECONDS)
