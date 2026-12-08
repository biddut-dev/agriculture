/*
 * BD Krishibid (BDকৃষিবিদ) Smart Irrigation Controller
 * Hardware: ESP32-S3 DevKitC / SuperMini / N16R8, Soil Moisture Sensor, DHT11/22, 2-Channel Relay
 *
 * ESP32-S3 Safe Pin Connections (avoids Flash/PSRAM GPIO 26-37 & USB GPIO 19-20):
 *   - Soil Moisture Sensor Analog Out -> GPIO 4  (ADC1_CH3)
 *   - DHT11 / DHT22 Data              -> GPIO 5
 *   - Relay 1 (Water Pump)            -> GPIO 15
 *   - Relay 2 (Aux Light/Fan)         -> GPIO 16
 *   - Optional Status LED             -> GPIO 2
 *   - Power mappings:
 *       * Soil & DHT VCC -> ESP32-S3 3V3
 *       * Soil & DHT GND -> ESP32-S3 GND
 *       * Relay Module VCC -> ESP32-S3 5V / VIN (5V USB)
 *       * Relay Module GND -> ESP32-S3 GND
 *
 * Arduino IDE Settings for ESP32-S3:
 *   - Board: "ESP32S3 Dev Module"
 *   - USB CDC On Boot: "Enabled" (if plugged into native USB port for Serial Monitor)
 *
 * Library Dependencies (Install via Sketch -> Include Library -> Manage Libraries):
 *   - ArduinoJson
 *   - DHT sensor library (and Adafruit Unified Sensor)
 */

#include <ArduinoJson.h>
#include <HTTPClient.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <DHT.h>

// WiFi Configuration - Change these to match your 2.4 GHz network
const char *ssid = "Nexora Agency";
const char *password = "nexora2g";

// Server API Endpoint (Live Vercel production server)
const char *serverUrl = "https://bd-krishibid-zeta.vercel.app/api/iot";

// ESP32-S3 Pin Configurations
const int SOIL_SENSOR_PIN = 4;  // ADC1_CH3 (safe analog input alongside Wi-Fi)
const int DHT_PIN = 5;          // Digital pin connected to DHT sensor
const int RELAY_PUMP_PIN = 15;  // Digital output for Relay 1 (Water Pump)
const int RELAY_AUX_PIN = 16;   // Digital output for Relay 2 (Aux Light/Fan)
const int STATUS_LED_PIN = 2;   // Optional external status LED (safe GPIO on S3)

// DHT Sensor Configuration
#define DHT_TYPE DHT22 // Change to DHT11 if using the blue DHT11 module
DHT dht(DHT_PIN, DHT_TYPE);

// Relay Trigger Logic
// Most 2-channel relay modules are ACTIVE-LOW (trigger on LOW signal).
// Set to 'true' if relay turns ON with LOW, or 'false' if it turns ON with HIGH.
const bool RELAY_ACTIVE_LOW = true;

// Soil Sensor Calibration Values (12-bit ADC: 0-4095)
// 1. Read raw value in dry air (DRY_VALUE)
// 2. Read raw value in wet soil/water (WET_VALUE)
const int DRY_VALUE = 3200; // Raw analog value in dry air
const int WET_VALUE = 1200; // Raw analog value in water

void writeRelay(int pin, bool state);

void setup() {
  Serial.begin(115200);
  delay(2000); // Allow ESP32-S3 USB CDC Serial time to enumerate

  // Configure 12-bit ADC (0-4095) and 11dB attenuation (full 0-3.3V range)
  analogReadResolution(12);
  analogSetAttenuation(ADC_11db);

  dht.begin();

  pinMode(RELAY_PUMP_PIN, OUTPUT);
  pinMode(RELAY_AUX_PIN, OUTPUT);
  pinMode(STATUS_LED_PIN, OUTPUT);

  // Initialize relays and LED to OFF
  writeRelay(RELAY_PUMP_PIN, false);
  writeRelay(RELAY_AUX_PIN, false);
  digitalWrite(STATUS_LED_PIN, LOW);

  // Connect to Wi-Fi
  Serial.println();
  Serial.print("Connecting to WiFi: ");
  Serial.println(ssid);

  WiFi.mode(WIFI_STA);
  WiFi.begin(ssid, password);
  while (WiFi.status() != WL_CONNECTED) {
    digitalWrite(STATUS_LED_PIN, !digitalRead(STATUS_LED_PIN));
    delay(200);
    Serial.print(".");
  }

  Serial.println("");
  Serial.println("WiFi connected successfully!");
  Serial.print("IP address: ");
  Serial.println(WiFi.localIP());

  // Flash LED to confirm connection
  for (int i = 0; i < 4; i++) {
    digitalWrite(STATUS_LED_PIN, !digitalRead(STATUS_LED_PIN));
    delay(150);
  }
  digitalWrite(STATUS_LED_PIN, LOW);
}

void loop() {
  if (WiFi.status() == WL_CONNECTED) {
    // Read raw soil moisture and map to percentage (0% - 100%)
    int rawVal = analogRead(SOIL_SENSOR_PIN);
    int moisturePercent = map(rawVal, DRY_VALUE, WET_VALUE, 0, 100);
    moisturePercent = constrain(moisturePercent, 0, 100);

    Serial.print("Raw Analog Value: ");
    Serial.print(rawVal);
    Serial.print(" | Soil Moisture: ");
    Serial.print(moisturePercent);
    Serial.println("%");

    // Read temperature and humidity from DHT sensor
    float tempVal = dht.readTemperature();
    float humidVal = dht.readHumidity();

    bool dhtValid = !isnan(tempVal) && !isnan(humidVal);
    if (!dhtValid) {
      Serial.println("Warning: Failed to read from DHT sensor!");
    } else {
      Serial.printf("DHT Temp: %.1f C, Humidity: %.1f%%\n", tempVal, humidVal);
    }

    // Initiate HTTPS Client connection (Vercel requires TLS)
    WiFiClientSecure client;
    client.setInsecure(); // Skip root CA pinning for demo/academic deployment
    HTTPClient http;
    http.setTimeout(10000);
    http.begin(client, serverUrl);
    http.addHeader("Content-Type", "application/json");

    // Create JSON Payload
    StaticJsonDocument<300> doc;
    doc["device_id"] = "esp32_01";
    doc["moisture"] = moisturePercent;
    if (dhtValid) {
      doc["temperature"] = tempVal;
      doc["humidity"] = humidVal;
    }

    String jsonString;
    serializeJson(doc, jsonString);

    Serial.print("Sending POST data: ");
    Serial.println(jsonString);

    // Send HTTP POST request
    int httpCode = http.POST(jsonString);

    if (httpCode >= 200 && httpCode < 300) {
      String response = http.getString();
      Serial.print("HTTP Response Code: ");
      Serial.println(httpCode);
      Serial.print("Response: ");
      Serial.println(response);

      // Parse response JSON from server
      StaticJsonDocument<500> responseDoc;
      DeserializationError error = deserializeJson(responseDoc, response);

      if (!error && responseDoc.containsKey("pump") && responseDoc.containsKey("aux")) {
        bool pumpState = responseDoc["pump"];
        bool auxState = responseDoc["aux"];

        writeRelay(RELAY_PUMP_PIN, pumpState);
        writeRelay(RELAY_AUX_PIN, auxState);
        digitalWrite(STATUS_LED_PIN, pumpState ? HIGH : LOW);

        Serial.printf(
            "Actuated Relays -> Pump: %s | Aux: %s\n",
            pumpState ? "ON" : "OFF", auxState ? "ON" : "OFF");
      } else {
        Serial.print("Failed to parse JSON response: ");
        Serial.println(error.c_str());
      }
    } else {
      Serial.print("HTTP Error: ");
      Serial.println(http.errorToString(httpCode).c_str());
    }

    http.end();
  } else {
    Serial.println("WiFi Disconnected. Reconnecting...");
    WiFi.disconnect();
    WiFi.reconnect();
    digitalWrite(STATUS_LED_PIN, LOW);
  }

  // Wait 5 seconds before next reading
  delay(5000);
}

// Helper function to write to active-low or active-high relay
void writeRelay(int pin, bool state) {
  if (RELAY_ACTIVE_LOW) {
    digitalWrite(pin, state ? LOW : HIGH);
  } else {
    digitalWrite(pin, state ? HIGH : LOW);
  }
}
