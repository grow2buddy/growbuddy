# version: 1.0.0
# Local-only Home Bridge helper. Edit the configuration, never share TOKEN.
import json
import network
import time

try:
    import urequests as requests
except ImportError:
    import requests

WIFI_SSID = ""
WIFI_PASSWORD = ""
BRIDGE_URL = "http://192.168.1.10:8787"
TOKEN = ""
DEVICE_ID = "esp32-local"
CLOCK_SYNCED = False
EVENT_SEQUENCE = 0


def _set_clock(server_time):
    global CLOCK_SYNCED
    from machine import RTC
    year = int(server_time[0:4])
    if year < 2024:
        return False
    RTC().datetime((
        year, int(server_time[5:7]), int(server_time[8:10]), 0,
        int(server_time[11:13]), int(server_time[14:16]),
        int(server_time[17:19]), 0,
    ))
    CLOCK_SYNCED = True
    return True


def sync_clock():
    global CLOCK_SYNCED
    if not TOKEN:
        return False
    response = None
    try:
        response = requests.get(
            BRIDGE_URL + "/ping",
            headers={"X-Device-Token": TOKEN},
        )
        if response.status_code != 200:
            CLOCK_SYNCED = False
            return False
        result = response.json()
        return _set_clock(result["serverTime"])
    except Exception as exc:
        CLOCK_SYNCED = False
        print("clock sync unavailable", type(exc).__name__)
        return False
    finally:
        if response is not None:
            response.close()


def connect(timeout=20):
    wlan = network.WLAN(network.STA_IF)
    wlan.active(True)
    if not wlan.isconnected():
        if not WIFI_SSID:
            print("wifi offline: set WIFI_SSID in lib/home.py")
            return False
        wlan.connect(WIFI_SSID, WIFI_PASSWORD)
        for _ in range(timeout):
            if wlan.isconnected():
                break
            time.sleep(1)
    if not wlan.isconnected():
        print("wifi fail; local functions still work")
        return False
    print("wifi ok", wlan.ifconfig()[0])
    if TOKEN and not CLOCK_SYNCED:
        sync_clock()
    return True


def pair(code, name="ESP32 workshop", caps=None):
    global TOKEN, CLOCK_SYNCED
    if len(code) != 6 or not code.isdigit():
        print("pair code must contain six digits")
        return None
    response = None
    try:
        response = requests.post(
            BRIDGE_URL + "/pair",
            data=json.dumps({
                "code": code,
                "deviceId": DEVICE_ID,
                "name": name,
                "caps": caps if caps is not None else ["mixed"],
            }),
            headers={"Content-Type": "application/json"},
        )
        if response.status_code != 200:
            print("pair rejected", response.status_code)
            return None
        result = response.json()
        TOKEN = result["token"]
        CLOCK_SYNCED = False
        _set_clock(result["serverTime"])
        print("pair succeeded; save the returned token privately in home.py")
        return TOKEN
    except Exception as exc:
        print("pair unavailable", type(exc).__name__)
        return None
    finally:
        if response is not None:
            response.close()


def local_ip():
    wlan = network.WLAN(network.STA_IF)
    return wlan.ifconfig()[0] if wlan.isconnected() else "offline"


def _iso_time():
    n = time.localtime()
    return "%04d-%02d-%02dT%02d:%02d:%02dZ" % (
        n[0], n[1], n[2], n[3], n[4], n[5]
    )


def post(payload):
    global EVENT_SEQUENCE
    if not TOKEN:
        print("offline: pair the device and set TOKEN")
        return False
    if not CLOCK_SYNCED and not sync_clock():
        print("event not sent: bridge clock unavailable")
        return False
    event_type = payload.get("type")
    event_payload = dict(payload)
    if "type" in event_payload:
        del event_payload["type"]
    EVENT_SEQUENCE = (EVENT_SEQUENCE + 1) % 1000000
    event_id = "%s-%d-%d-%d" % (
        DEVICE_ID[:24], int(time.time()), time.ticks_ms(), EVENT_SEQUENCE
    )
    body = {
        "id": event_id,
        "type": event_type,
        "at": _iso_time(),
        "payload": event_payload,
    }
    response = None
    try:
        response = requests.post(
            BRIDGE_URL + "/event",
            data=json.dumps(body),
            headers={
                "Content-Type": "application/json",
                "X-Device-Token": TOKEN,
            },
        )
        ok = 200 <= response.status_code < 300
        print("posted" if ok else "bridge rejected", event_type)
        return ok
    except Exception as exc:
        print("network unavailable", type(exc).__name__)
        return False
    finally:
        if response is not None:
            response.close()
