# version: 1.0.0
import dht
import time
from machine import ADC, Pin
import home

SOIL_PIN = 34
LIGHT_PIN = 35
DHT_PIN = 15
PUMP_PIN = 26
DRY_LEVEL = 2600
SAMPLE_SECONDS = 600
PUMP_SECONDS = 4
MIN_WATER_INTERVAL_SECONDS = 21600


def analog(pin_number):
    sensor = ADC(Pin(pin_number))
    sensor.atten(ADC.ATTN_11DB)
    sensor.width(ADC.WIDTH_12BIT)
    return sensor


soil = analog(SOIL_PIN)
light = analog(LIGHT_PIN)
climate = dht.DHT22(Pin(DHT_PIN))
pump = Pin(PUMP_PIN, Pin.OUT)
pump.value(1)
online = home.connect()
last_water = time.ticks_add(time.ticks_ms(), -MIN_WATER_INTERVAL_SECONDS * 1000)

while True:
    soil_value = soil.read()
    light_value = light.read()
    try:
        climate.measure()
        temperature = climate.temperature()
        humidity = climate.humidity()
        climate_ok = True
    except OSError:
        temperature = 0
        humidity = 0
        climate_ok = False
    print("plant", soil_value, light_value, temperature, humidity, climate_ok)
    if online:
        moisture = 100 - soil_value * 100 // 4095
        payload = {"type": "plant", "moisture": moisture, "light": light_value}
        if climate_ok:
            payload["temperature"] = temperature
        sent = home.post(payload)
        if not sent:
            online = home.connect(3)
    now = time.ticks_ms()
    if soil_value > DRY_LEVEL and time.ticks_diff(now, last_water) >= MIN_WATER_INTERVAL_SECONDS * 1000:
        pump.value(0)
        try:
            time.sleep(PUMP_SECONDS)
        finally:
            pump.value(1)
        last_water = time.ticks_ms()
        time.sleep(30)
    time.sleep(SAMPLE_SECONDS)
