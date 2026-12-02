# version: 1.0.0
from machine import ADC, Pin
import time

LDR_PIN = 34
LED_PIN = 25
ON_LEVEL = 600
OFF_LEVEL = 900
SAMPLE_MS = 100

ldr = ADC(Pin(LDR_PIN))
ldr.atten(ADC.ATTN_11DB)
ldr.width(ADC.WIDTH_12BIT)
led = Pin(LED_PIN, Pin.OUT, value=0)
is_on = False

if ON_LEVEL >= OFF_LEVEL:
    raise ValueError("ON_LEVEL must be lower than OFF_LEVEL")

print("record light values, then tune both thresholds")
while True:
    value = ldr.read()
    print("light", value)
    if not is_on and value < ON_LEVEL:
        is_on = True
        led.value(1)
    elif is_on and value > OFF_LEVEL:
        is_on = False
        led.value(0)
    time.sleep_ms(SAMPLE_MS)
