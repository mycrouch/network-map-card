# Network Map Card

A Home Assistant Lovelace card that draws your home network as a live map: internet throughput at the top, then your gateway, switches and access points connected the way they're actually cabled, each with CPU and memory bars. Below the map are your Wi-Fi networks with client counts and a 24-hour trend, and a row of people showing whose phone is on home Wi-Fi.

It was built for UniFi (the UniFi Network integration's device, speed and client sensors), but any sensors in the same shape work.

| Wide column | Narrow column or phone |
| --- | --- |
| ![Wide](images/wide.png) | ![Narrow](images/narrow.png) |

## Features

- **Live map.** Devices are laid out by their `parent`, with dots running along each link. The internet link runs faster the busier it is.
- **Internet.** Download and upload in Mbps (converted from KiB/s, MiB/s, kB/s or bit/s), with the WAN IP on the gateway. The globe and link turn red if the WAN is down.
- **Device health.** A CPU bar (green, red above 80%) and a memory bar (blue, amber above 75%, red above 90%) on every device, plus uptime. A device that drops offline turns red with a dashed link.
- **Firmware.** The header reads "All devices online · firmware current", or names what's offline, or counts updates available.
- **Wi-Fi networks.** Client count and a 24-hour line for each SSID.
- **Phones on Wi-Fi.** Each person's picture, greyed out with a grey dot when their phone isn't on home Wi-Fi.
- **Tap for detail.** Every device, network and person opens its entity.

## Installation

### HACS (custom repository)

1. In HACS, open the menu and choose **Custom repositories**.
2. Add `https://github.com/mycrouch/network-map-card` with the type **Dashboard**.
3. Install **Network Map Card** and reload your browser.

### Manual

Copy `network-map-card.js` to `/config/www/` and add it as a dashboard resource (`/local/network-map-card.js`, type **JavaScript module**).

## Configuration

Title, history window and internet speed are in the visual editor; devices, networks and people go in the code editor.

```yaml
type: custom:network-map-card
title: Network
wan_max_mbps: 100        # internet speed at which the link animates fastest
wan:
  status: binary_sensor.gateway_wan_status
  ip: sensor.gateway_external_ip
  download: sensor.gateway_download_speed
  upload: sensor.gateway_upload_speed
devices:
  - name: Gateway
    kind: gateway          # gateway | switch | ap
    label: Gateway
    state: sensor.gateway_state
    cpu: sensor.gateway_cpu_utilization
    memory: sensor.gateway_memory_utilization
    uptime: sensor.gateway_uptime
    firmware: update.gateway_firmware
  - name: Main switch
    kind: switch
    parent: Gateway        # the device it plugs into
    state: sensor.switch_state
    cpu: sensor.switch_cpu_utilization
    memory: sensor.switch_memory_utilization
  - name: Lounge AP
    kind: ap
    parent: Main switch
    state: sensor.lounge_ap_state
ssids:
  - name: Home
    entity: sensor.home_clients
people:
  - name: Jason
    tracker: device_tracker.jason_phone
    person: person.jason
```

## Related projects

| Project | What it is |
| --- | --- |
| [house-energy-card](https://github.com/mycrouch/house-energy-card) | Isometric house view of solar, grid and home power |
| [door-status-card](https://github.com/mycrouch/door-status-card) | Doors with their security screens and locks, plus motion sensors |
| [access-control-card](https://github.com/mycrouch/access-control-card) | Locks and garage doors as press-and-hold buttons with cameras |
| [temperature-overview-card](https://github.com/mycrouch/temperature-overview-card) | Every room's temperature and humidity, tiles or list |

## Licence

MIT © Jason Crouch
