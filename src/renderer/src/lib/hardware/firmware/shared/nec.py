# version: 1.0.0
# NEC infrared receiver and 38 kHz transmitter for the lesson modules.
from machine import Pin, PWM, time_pulse_us
import time


class NECReceiver:
    def __init__(self, pin_number):
        self.pin = Pin(pin_number, Pin.IN)

    def receive(self, max_wait_ms=20):
        started = time.ticks_ms()
        while self.pin.value() == 1:
            if time.ticks_diff(time.ticks_ms(), started) >= max_wait_ms:
                return None
            time.sleep_us(100)
        leader_low = time_pulse_us(self.pin, 0, 15000)
        if not 7500 <= leader_low <= 10500:
            return None
        leader_high = time_pulse_us(self.pin, 1, 8000)
        if not 3500 <= leader_high <= 5500:
            return None
        values = []
        for _ in range(32):
            low = time_pulse_us(self.pin, 0, 2500)
            high = time_pulse_us(self.pin, 1, 3500)
            if low < 0 or high < 0:
                return None
            values.append(1 if high > 1000 else 0)
        data = []
        for byte_index in range(4):
            value = 0
            for bit in range(8):
                value |= values[byte_index * 8 + bit] << bit
            data.append(value)
        if data[3] != ((~data[2]) & 0xFF):
            return None
        address = data[0] if data[1] == ((~data[0]) & 0xFF) else data[0] | (data[1] << 8)
        return address, data[2]


class NECTransmitter:
    def __init__(self, pin_number):
        self.carrier = PWM(Pin(pin_number), freq=38000)
        self.carrier.duty(0)

    def _mark(self, microseconds):
        self.carrier.duty(330)
        time.sleep_us(microseconds)
        self.carrier.duty(0)

    def _send_byte(self, value):
        for bit in range(8):
            self._mark(560)
            time.sleep_us(1690 if value & (1 << bit) else 560)

    def transmit(self, address, command):
        self._mark(9000)
        time.sleep_us(4500)
        self._send_byte(address & 0xFF)
        self._send_byte((address >> 8) & 0xFF)
        self._send_byte(command & 0xFF)
        self._send_byte((~command) & 0xFF)
        self._mark(560)
        self.carrier.duty(0)
