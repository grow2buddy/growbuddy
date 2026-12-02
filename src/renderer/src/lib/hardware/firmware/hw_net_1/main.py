# version: 1.0.0
import dht
import time
from machine import Pin
import home

DHT_PIN = 4
INTERVAL_SECONDS = 600

sensor = dht.DHT22(Pin(DHT_PIN))
online = home.connect()

while True:
    try:
        sensor.measure()
        temperature = sensor.temperature()
        humidity = sensor.humidity()
        print("T", temperature, "H", humidity)
        if online:
            sent = home.post({"type": "climate", "t": temperature, "h": humidity})
            if not sent:
                online = home.connect(3)
    except OSError:
        print("sensor error; check DHT22 wiring")
    time.sleep(INTERVAL_SECONDS)
