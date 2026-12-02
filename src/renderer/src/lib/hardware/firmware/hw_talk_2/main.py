# version: 1.0.0
from machine import Pin
import time
from nec import NECReceiver, NECTransmitter

RX_PIN = 15
TX_PIN = 4
BUTTON_PIN = 27

receiver = NECReceiver(RX_PIN)
transmitter = NECTransmitter(TX_PIN)
button = Pin(BUTTON_PIN, Pin.IN, Pin.PULL_UP)
learned = None

print("ready: point an NEC remote at the receiver")
while True:
    frame = receiver.receive(20)
    if frame is not None:
        learned = frame
        print("learned", hex(frame[0]), hex(frame[1]))
    if button.value() == 0:
        time.sleep_ms(30)
        if button.value() == 0 and learned is not None:
            transmitter.transmit(learned[0], learned[1])
            print("sent", hex(learned[0]), hex(learned[1]))
            while button.value() == 0:
                time.sleep_ms(10)
            time.sleep_ms(400)
        elif learned is None:
            print("learn a code first")
