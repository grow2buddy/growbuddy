# version: 1.0.0
from machine import ADC, Pin
import time

SOIL_PIN = 34
PUMP_PIN = 26
DRY_LEVEL = 2600
PUMP_MS = 4000
WAIT_MS = 30000

soil = ADC(Pin(SOIL_PIN))
soil.atten(ADC.ATTN_11DB)
soil.width(ADC.WIDTH_12BIT)
pump = Pin(PUMP_PIN, Pin.OUT)
pump.value(1)

print("test over a cup first; keep water away from USB")
try:
    while True:
        value = soil.read()
        print("soil", value)
        if value > DRY_LEVEL:
            print("watering", PUMP_MS)
            pump.value(0)
            time.sleep_ms(PUMP_MS)
            pump.value(1)
            print("pump off; observe the soil")
            time.sleep_ms(WAIT_MS)
        time.sleep(2)
finally:
    pump.value(1)
    print("pump forced off")
