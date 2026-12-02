# version: 1.0.0
from machine import Pin
import time
import codes
from nec import NECReceiver, NECTransmitter

RX_PIN = 15
TX_PIN = 4
BUTTON_PIN = 27
LEARN_HOLD_MS = 2000

receiver = NECReceiver(RX_PIN)
transmitter = NECTransmitter(TX_PIN)
button = Pin(BUTTON_PIN, Pin.IN, Pin.PULL_UP)
power_code = codes.POWER
learning = False


def save_code(frame):
    with open("codes.py", "w") as output:
        output.write("# version: 1.0.0\nPOWER = %r\n" % (frame,))


print("short press sends; hold two seconds then use the remote to learn")
while True:
    frame = receiver.receive(20)
    if learning and frame is not None:
        power_code = frame
        save_code(frame)
        learning = False
        print("saved power code", hex(frame[0]), hex(frame[1]))
    if button.value() == 0:
        time.sleep_ms(30)
        if button.value() == 0:
            started = time.ticks_ms()
            while button.value() == 0:
                time.sleep_ms(10)
            held = time.ticks_diff(time.ticks_ms(), started)
            if held >= LEARN_HOLD_MS:
                learning = True
                print("learning: press the TV remote power key once")
            elif power_code is not None:
                transmitter.transmit(power_code[0], power_code[1])
                print("power code sent")
                time.sleep_ms(400)
            else:
                print("no saved code; hold to learn")
