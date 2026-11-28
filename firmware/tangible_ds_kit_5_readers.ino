/*
  Tangible Data Structure Kit - NodeMCU ESP-32S v1.1  (FINAL, 5 readers)
  ----------------------------------------------------------------------
  * 5 x MFRC522 on one shared SPI bus (slot 1 = LEFT end ... slot 5 = RIGHT end)
  * 16x2 I2C LCD  +  push button (short press = change mode, long press = resync)
  * Dual WebSocket: client -> PC server (port 5000)  AND  server on port 81 (browser)
  * Built-in HTTP server on port 80 (/status) for browser probing
  * Operation validation for STACK / QUEUE / LIST

  SLOT NUMBERING (mark these on your track):
      slot 1 = left end  = STACK base / QUEUE front / LIST head
      slot 5 = right end = STACK top (grows right) / QUEUE back / LIST tail

  RULES
      STACK : push -> next free slot after the last block (slot 1 when empty)
              pop  -> only the right-most block
      QUEUE : enqueue -> next free slot after the last block (slot 1 when empty)
              dequeue -> only the left-most block  (leave the others where they are)
      LIST  : insert at ANY empty slot, remove ANY block
      A wrong move is NOT sent to the visualizer. The LCD tells you how to fix it:
          wrong placement -> remove that block again
          wrong removal   -> put the same block back in the same slot
*/

#include <SPI.h>
#include <Wire.h>
#include <WiFi.h>
#include <WebServer.h>
#include <WebSocketsClient.h>
#include <WebSocketsServer.h>
#include <MFRC522.h>
#include <LiquidCrystal_I2C.h>

// ======================= 1. WI-FI (mobile hotspot, 2.4 GHz) =======================
const char* ssid     = "Redmi Note 9";
const char* password = "00000000";

// ======================= 2. PC SERVER (WebSocket client target) ===================
// Matches the IP shown in your web dashboard (ws://10.244.253.219:5000)
const char* ws_host    = "10.244.253.219";
const uint16_t ws_port = 5000;
const char* ws_path    = "/?client=esp32"; // Identifies this device as ESP32 hardware

// ======================= 3. PINS (NodeMCU ESP-32S v1.1 labels) ====================
#define SPI_SCK_PIN   18
#define SPI_MISO_PIN  19
#define SPI_MOSI_PIN  23
#define RST_PIN        4      // shared by all 5 readers

#define SS_1   5              // reader 1 (slot 1)
#define SS_2  16              // reader 2
#define SS_3  17              // reader 3
#define SS_4  25              // reader 4
#define SS_5  26              // reader 5

#define I2C_SDA_PIN   21
#define I2C_SCL_PIN   22
#define BUTTON_PIN    15      // button between P15 and GND

// ======================= 4. SETTINGS ==============================================
#define MAX_SLOTS 5
const uint8_t ACTIVE_SLOTS = 5;   // set to 1, 2, 3... while you are still wiring readers

const uint8_t ADD_CONFIRM    = 2; // scans in a row that must show a tag before it counts
const uint8_t REMOVE_CONFIRM = 3; // scans in a row that must show NO tag before removal counts
const unsigned long LONG_PRESS_MS = 1200;

// ===================================================================================

const uint8_t SS_PINS[MAX_SLOTS] = {SS_1, SS_2, SS_3, SS_4, SS_5};

MFRC522 readers[MAX_SLOTS] = {
  MFRC522(SS_1, MFRC522::UNUSED_PIN),
  MFRC522(SS_2, MFRC522::UNUSED_PIN),
  MFRC522(SS_3, MFRC522::UNUSED_PIN),
  MFRC522(SS_4, MFRC522::UNUSED_PIN),
  MFRC522(SS_5, MFRC522::UNUSED_PIN)
};

LiquidCrystal_I2C lcd(0x27, 16, 2);
WebSocketsClient webSocketClient;
WebSocketsServer webSocketServer = WebSocketsServer(81);
WebServer httpServer(80);

// ---------- data-structure modes ----------
#define M_STACK 0
#define M_QUEUE 1
#define M_LIST  2
const char* structures[]      = {"stack", "queue", "list"};
const char* structureLabels[] = {"STACK", "QUEUE", "LIST"};
uint8_t mode = M_STACK;

// ---------- per-slot state ----------
String  phys[MAX_SLOTS];      // tag physically present (confirmed)
String  logic[MAX_SLOTS];     // block that is part of the data structure
bool    stray[MAX_SLOTS];     // wrongly placed block (must be removed)
bool    missing[MAX_SLOTS];   // wrongly removed block (must be put back)
String  pend[MAX_SLOTS];      // latest raw reading
uint8_t cnt[MAX_SLOTS];       // scans in a row that gave 'pend'

// ---------- button ----------
bool lastButtonReading = HIGH;
bool buttonState = HIGH;
unsigned long lastDebounceTime = 0;
unsigned long buttonPressStart = 0;
bool longPressHandled = false;

// ===================================================================================
//                                      LCD
// ===================================================================================
String lastL0 = "", lastL1 = "";
String tmpL0 = "", tmpL1 = "";
unsigned long tmpUntil = 0;

void updateLcd(const String& line0, const String& line1) {
  String l0 = line0, l1 = line1;
  while (l0.length() < 16) l0 += " ";
  while (l1.length() < 16) l1 += " ";
  l0 = l0.substring(0, 16);
  l1 = l1.substring(0, 16);
  if (l0 == lastL0 && l1 == lastL1) return;
  lastL0 = l0; lastL1 = l1;
  lcd.setCursor(0, 0); lcd.print(l0);
  lcd.setCursor(0, 1); lcd.print(l1);
}

void flashLcd(const String& a, const String& b, unsigned long ms = 2000) {
  tmpL0 = a; tmpL1 = b;
  tmpUntil = millis() + ms;
  updateLcd(a, b);
}

void initLcd() {
  Wire.begin(I2C_SDA_PIN, I2C_SCL_PIN);
  uint8_t foundAddr = 0x27;
  for (uint8_t addr : {0x27, 0x3F}) {
    Wire.beginTransmission(addr);
    if (Wire.endTransmission() == 0) {
      foundAddr = addr;
      Serial.printf("[LCD] Detected I2C LCD at address 0x%02X\n", foundAddr);
      break;
    }
  }
  lcd = LiquidCrystal_I2C(foundAddr, 16, 2);
  lcd.init();
  lcd.backlight();
  updateLcd("Tangible DS Kit", "Booting...");
}

// ===================================================================================
//                          structure helpers (use LOGICAL state)
// ===================================================================================
int lastLogical() {
  for (int k = ACTIVE_SLOTS - 1; k >= 0; k--) if (logic[k].length() > 0) return k;
  return -1;
}
int firstLogical() {
  for (int k = 0; k < ACTIVE_SLOTS; k++) if (logic[k].length() > 0) return k;
  return -1;
}
int logicalCount() {
  int n = 0;
  for (int k = 0; k < ACTIVE_SLOTS; k++) if (logic[k].length() > 0) n++;
  return n;
}
int errorCount() {
  int n = 0;
  for (int k = 0; k < ACTIVE_SLOTS; k++) { if (stray[k]) n++; if (missing[k]) n++; }
  return n;
}
String leftLogicalNeighbour(int i) {
  for (int k = i - 1; k >= 0; k--) if (logic[k].length() > 0) return logic[k];
  return "";
}
bool logicHasUid(const String& uid, int exceptSlot) {
  for (int k = 0; k < ACTIVE_SLOTS; k++) if (k != exceptSlot && logic[k] == uid) return true;
  return false;
}

void printState() {
  Serial.print("[STATE] ");
  for (int k = 0; k < ACTIVE_SLOTS; k++) {
    Serial.print(k + 1); Serial.print(":");
    Serial.print(logic[k].length() ? logic[k] : String("-"));
    if (stray[k]) Serial.print("(stray)");
    if (missing[k]) Serial.print("(missing)");
    Serial.print("  ");
  }
  Serial.println();
}

void refreshLcd() {
  if (tmpUntil && millis() < tmpUntil) { updateLcd(tmpL0, tmpL1); return; }
  tmpUntil = 0;

  // pending error -> tell the student what to do
  for (int k = 0; k < ACTIVE_SLOTS; k++) {
    if (stray[k])   { updateLcd("WRONG BLOCK!",   "Remove slot " + String(k + 1)); return; }
  }
  for (int k = 0; k < ACTIVE_SLOTS; k++) {
    if (missing[k]) { updateLcd("BLOCK MISSING!", "Put back slot " + String(k + 1)); return; }
  }

  // idle screen
  String top = String(structureLabels[mode]);
  String n   = "n=" + String(logicalCount());
  while (top.length() + n.length() < 16) top += " ";
  top += n;
  String bottom = (WiFi.status() == WL_CONNECTED) ? "IP:" + WiFi.localIP().toString() : String("WiFi lost");
  updateLcd(top, bottom);
}

// ===================================================================================
//                                   JSON / WebSocket
// ===================================================================================
void sendJson(const String& msg) {
  if (WiFi.status() == WL_CONNECTED) {
    webSocketServer.broadcastTXT(msg.c_str(), msg.length());
    if (webSocketClient.isConnected()) webSocketClient.sendTXT(msg.c_str(), msg.length());
  }
  Serial.println("-> " + msg);
}

String buildSnapshot() {
  String s = "{\"type\":\"snapshot\",\"source\":\"ESP32\",\"structure\":\"" + String(structures[mode]) + "\",\"items\":[";
  bool first = true;
  for (int k = 0; k < ACTIVE_SLOTS; k++) {
    if (logic[k].length() > 0) {
      if (!first) s += ",";
      s += "{\"id\":\"" + logic[k] + "\"}";
      first = false;
    }
  }
  s += "]}";
  return s;
}

void sendIdEvent(const char* type, const String& id) {
  sendJson("{\"type\":\"" + String(type) + "\",\"id\":\"" + id + "\",\"source\":\"ESP32\"}");
}

void onServerEvent(uint8_t num, WStype_t type, uint8_t* payload, size_t length) {
  switch (type) {
    case WStype_CONNECTED: {
      Serial.println("[WS-Server] Browser connected to ESP32 direct (port 81)");
      flashLcd("WS: Connected!", "Mode: " + String(structureLabels[mode]), 1500);
      String s = buildSnapshot();
      webSocketServer.sendTXT(num, s.c_str(), s.length());
      break;
    }
    case WStype_DISCONNECTED:
      Serial.println("[WS-Server] Browser disconnected");
      break;
    case WStype_TEXT:
      Serial.printf("[WS-Server] Received: %.*s\n", (int)length, (char*)payload);
      break;
    default:
      break;
  }
}

void onClientEvent(WStype_t type, uint8_t* payload, size_t length) {
  switch (type) {
    case WStype_CONNECTED: {
      Serial.println("[WS-Client] Connected to PC relay server!");
      flashLcd("PC: Connected!", "Mode: " + String(structureLabels[mode]), 1500);
      // Inform relay server of current mode and initial snapshot
      String structMsg = "{\"type\":\"structure\",\"structure\":\"" + String(structures[mode]) + "\",\"source\":\"ESP32\"}";
      webSocketClient.sendTXT(structMsg.c_str(), structMsg.length());
      String s = buildSnapshot();
      webSocketClient.sendTXT(s.c_str(), s.length());
      break;
    }
    case WStype_DISCONNECTED:
      Serial.println("[WS-Client] Disconnected from PC relay server (will auto-reconnect)");
      break;
    case WStype_TEXT:
      Serial.printf("[WS-Client] Received: %.*s\n", (int)length, (char*)payload);
      break;
    default:
      break;
  }
}

// ===================================================================================
//                                   Wi-Fi & HTTP Probe
// ===================================================================================
void handleHttpProbe() {
  httpServer.sendHeader("Access-Control-Allow-Origin", "*");
  String json = "{";
  json += "\"status\":\"online\",";
  json += "\"device\":\"ESP32-TDS-KIT\",";
  json += "\"ip\":\"" + WiFi.localIP().toString() + "\",";
  json += "\"uptime_ms\":" + String(millis()) + ",";
  json += "\"ws_connected\":" + String(webSocketClient.isConnected() ? "true" : "false");
  json += "}";
  httpServer.send(200, "application/json", json);
}

void connectToWiFi() {
  Serial.println("\n----------------------------------------");
  Serial.print("[Wi-Fi] Connecting to hotspot: ");
  Serial.println(ssid);
  updateLcd("Connecting WiFi", ssid);

  WiFi.disconnect(true);
  delay(100);
  WiFi.mode(WIFI_STA);
  WiFi.setSleep(false);
  WiFi.setAutoReconnect(true);
  WiFi.begin(ssid, password);

  unsigned long startAttemptTime = millis();
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
    if (millis() - startAttemptTime >= 15000) {
      WiFi.disconnect(true);
      delay(500);
      WiFi.begin(ssid, password);
      startAttemptTime = millis();
    }
  }
  Serial.println("\n[Wi-Fi] Connected");
  Serial.print("[Wi-Fi] ESP32 IP: ");
  Serial.println(WiFi.localIP());
  Serial.println("----------------------------------------");
}

// ===================================================================================
//                         OPERATION VALIDATION  (the rules)
// ===================================================================================
void rejectMove(const String& msg) {
  Serial.println("[REJECTED] " + msg);
  flashLcd("INVALID MOVE", msg, 2500);
  sendJson("{\"type\":\"warning\",\"title\":\"INVALID MOVE\",\"message\":\"" + msg + "\",\"line0\":\"INVALID MOVE\",\"line1\":\"" + msg + "\",\"source\":\"ESP32\"}");
}

String opName(bool adding) {
  if (mode == M_STACK) return adding ? "PUSH" : "POP";
  if (mode == M_QUEUE) return adding ? "ENQUEUE" : "DEQUEUE";
  return adding ? "INSERT" : "REMOVE";
}

void announceOk(bool adding, const String& uid) {
  String arrow = adding ? " -> " : " <- ";
  flashLcd(opName(adding) + arrow + String(structureLabels[mode]), "ID: " + uid, 1500);
}

// A tag was confirmed in slot i
void handlePlaced(int i, const String& uid) {
  Serial.println("[TAG PLACED] slot " + String(i + 1) + "  " + uid);

  // 1) the same block that was wrongly removed is back in its slot -> silently fixed
  if (missing[i] && logic[i] == uid) {
    missing[i] = false;
    flashLcd("Block restored", "Slot " + String(i + 1), 1500);
    printState();
    return;
  }
  // 2) a different block in a slot whose own block is missing
  if (logic[i].length() > 0 && logic[i] != uid) {
    stray[i] = true;
    rejectMove("Wrong block");
    printState();
    return;
  }
  // 3) another error is still waiting to be fixed
  if (errorCount() > 0) {
    stray[i] = true;
    rejectMove("Fix error first");
    printState();
    return;
  }
  // 4) this block is already part of the structure in another slot
  if (logicHasUid(uid, i)) {
    stray[i] = true;
    rejectMove("Wrong slot");
    printState();
    return;
  }

  // 5) mode rules
  if (mode == M_LIST) {
    String after = leftLogicalNeighbour(i);
    String afterField = after.length() ? ("\"" + after + "\"") : String("null");
    logic[i] = uid;
    sendJson("{\"type\":\"insert\",\"id\":\"" + uid + "\",\"after\":" + afterField + ",\"source\":\"ESP32\"}");
    announceOk(true, uid);
    printState();
    return;
  }

  // stack and queue: new block must go right after the last block (slot 1 if empty)
  int expected = (lastLogical() < 0) ? 0 : lastLogical() + 1;
  if (expected >= ACTIVE_SLOTS) {
    stray[i] = true;
    rejectMove("Track full");
    printState();
    return;
  }
  if (i != expected) {
    stray[i] = true;
    rejectMove("Use slot " + String(expected + 1));
    printState();
    return;
  }

  logic[i] = uid;
  sendIdEvent(mode == M_STACK ? "push" : "enqueue", uid);
  announceOk(true, uid);
  printState();
}

// A tag disappeared from slot i
void handleRemoved(int i, const String& uid) {
  Serial.println("[TAG REMOVED] slot " + String(i + 1) + "  " + uid);

  // 1) a wrongly placed block was taken away again -> error cleared, nothing sent
  if (stray[i]) {
    stray[i] = false;
    flashLcd("Block removed", "Error cleared", 1500);
    printState();
    return;
  }
  if (logic[i] != uid) return;      // not part of the structure

  // 2) another error is still waiting to be fixed
  if (errorCount() > 0) {
    missing[i] = true;
    rejectMove("Fix error first");
    printState();
    return;
  }

  // 3) mode rules
  if (mode == M_LIST) {
    logic[i] = "";
    sendIdEvent("remove", uid);
    announceOk(false, uid);
    printState();
    return;
  }
  if (mode == M_STACK) {
    int top = lastLogical();
    if (i != top) {
      missing[i] = true;
      rejectMove("Take slot " + String(top + 1) + " only");
      printState();
      return;
    }
    logic[i] = "";
    sendJson("{\"type\":\"pop\",\"source\":\"ESP32\"}");
  } else {   // queue
    int front = firstLogical();
    if (i != front) {
      missing[i] = true;
      rejectMove("Take slot " + String(front + 1) + " only");
      printState();
      return;
    }
    logic[i] = "";
    sendJson("{\"type\":\"dequeue\",\"source\":\"ESP32\"}");
  }
  announceOk(false, uid);
  printState();
}

// ===================================================================================
//                                  RFID scanning
// ===================================================================================
String uidToString(MFRC522::Uid uid) {
  String s = "";
  for (byte i = 0; i < uid.size; i++) {
    if (uid.uidByte[i] < 0x10) s += "0";
    s += String(uid.uidByte[i], HEX);
  }
  s.toUpperCase();
  return s;
}

// Returns the UID in slot i, or "" when empty. WUPA also wakes tags halted on the previous scan.
String readRaw(int i) {
  byte atqa[2];
  byte atqaSize = sizeof(atqa);
  MFRC522::StatusCode st = readers[i].PICC_WakeupA(atqa, &atqaSize);
  if (st != MFRC522::STATUS_OK && st != MFRC522::STATUS_COLLISION) return "";
  if (!readers[i].PICC_ReadCardSerial()) return "";
  String uid = uidToString(readers[i].uid);
  readers[i].PICC_HaltA();
  readers[i].PCD_StopCrypto1();
  return uid;
}

void scanSlot(int i, bool silent) {
  String raw = readRaw(i);

  // crosstalk guard: a tag already confirmed in another slot cannot also be here
  if (raw.length() > 0) {
    for (int j = 0; j < ACTIVE_SLOTS; j++) {
      if (j != i && phys[j] == raw) { raw = ""; break; }
    }
  }

  if (raw == pend[i]) {
    if (cnt[i] < 255) cnt[i]++;
  } else {
    pend[i] = raw;
    cnt[i] = 1;
  }

  uint8_t need = pend[i].length() > 0 ? ADD_CONFIRM : REMOVE_CONFIRM;
  if (cnt[i] >= need && phys[i] != pend[i]) {
    String oldUid = phys[i];
    String newUid = pend[i];

    if (oldUid.length() > 0 && newUid.length() > 0) {         // tag swapped
      phys[i] = "";
      if (!silent) handleRemoved(i, oldUid);
      phys[i] = newUid;
      if (!silent) handlePlaced(i, newUid);
    } else if (newUid.length() > 0) {                          // tag placed
      phys[i] = newUid;
      if (!silent) handlePlaced(i, newUid);
    } else {                                                   // tag removed
      phys[i] = "";
      if (!silent) handleRemoved(i, oldUid);
    }
  }
}

void copyPhysicalToLogical() {
  for (int k = 0; k < MAX_SLOTS; k++) {
    logic[k] = phys[k];
    stray[k] = false;
    missing[k] = false;
  }
}

// ===================================================================================
//                                      Button
// ===================================================================================
void changeMode() {
  mode = (mode + 1) % 3;
  Serial.print("[Button] Mode -> ");
  Serial.println(structureLabels[mode]);
  copyPhysicalToLogical();           // current blocks become the new structure
  
  // Inform server of structure mode change and send snapshot
  String structMsg = "{\"type\":\"structure\",\"structure\":\"" + String(structures[mode]) + "\",\"source\":\"ESP32\"}";
  sendJson(structMsg);
  sendJson(buildSnapshot());

  flashLcd("Mode: " + String(structureLabels[mode]), "n=" + String(logicalCount()), 1500);
  printState();
}

void resyncNow() {
  Serial.println("[Button] Long press -> resync with the track");
  copyPhysicalToLogical();
  String structMsg = "{\"type\":\"structure\",\"structure\":\"" + String(structures[mode]) + "\",\"source\":\"ESP32\"}";
  sendJson(structMsg);
  sendJson(buildSnapshot());
  flashLcd("Resynced", "Mode: " + String(structureLabels[mode]), 1500);
  printState();
}

void handleButton() {
  bool reading = digitalRead(BUTTON_PIN);
  if (reading != lastButtonReading) lastDebounceTime = millis();

  if ((millis() - lastDebounceTime) > 40) {
    if (reading != buttonState) {
      buttonState = reading;
      if (buttonState == LOW) {
        buttonPressStart = millis();
        longPressHandled = false;
      } else if (!longPressHandled) {
        changeMode();                                  // short press
      }
    }
    if (buttonState == LOW && !longPressHandled && (millis() - buttonPressStart >= LONG_PRESS_MS)) {
      longPressHandled = true;
      resyncNow();                                     // long press
    }
  }
  lastButtonReading = reading;
}

// ===================================================================================
//                                   setup / loop
// ===================================================================================
void setup() {
  Serial.begin(115200);
  delay(500);

  pinMode(BUTTON_PIN, INPUT_PULLUP);
  initLcd();
  connectToWiFi();

  // ---- HTTP Server for Browser Probe (Port 80) ----
  httpServer.on("/status", HTTP_GET, handleHttpProbe);
  httpServer.enableCORS(true);
  httpServer.begin();

  // ---- RFID: shared bus, one chip-select per reader, ONE hard reset ----
  for (int i = 0; i < MAX_SLOTS; i++) {
    pinMode(SS_PINS[i], OUTPUT);
    digitalWrite(SS_PINS[i], HIGH);
  }
  SPI.begin(SPI_SCK_PIN, SPI_MISO_PIN, SPI_MOSI_PIN, -1);

  pinMode(RST_PIN, OUTPUT);
  digitalWrite(RST_PIN, LOW);  delay(50);
  digitalWrite(RST_PIN, HIGH); delay(50);

  for (int i = 0; i < ACTIVE_SLOTS; i++) {
    readers[i].PCD_Init();                 // soft reset only (reset pin not passed to the library)
    delay(10);
    byte v = readers[i].PCD_ReadRegister(MFRC522::VersionReg);
    Serial.printf("[RFID] Reader %d version: 0x%02X %s\n", i + 1, v,
                  (v == 0x00 || v == 0xFF) ? "  <-- NOT RESPONDING, check wiring" : "(ok)");
  }

  // silent start-up scan: blocks already on the track become the starting structure
  for (int round = 0; round < REMOVE_CONFIRM + 2; round++) {
    for (int i = 0; i < ACTIVE_SLOTS; i++) scanSlot(i, true);
  }
  copyPhysicalToLogical();
  printState();

  // ---- WebSockets ----
  webSocketServer.begin();
  webSocketServer.onEvent(onServerEvent);

  // Connect to PC server with "?client=esp32" so the website registers hardware
  webSocketClient.begin(ws_host, ws_port, ws_path);
  webSocketClient.onEvent(onClientEvent);
  webSocketClient.setReconnectInterval(3000);

  Serial.println("Ready. Browser visualizer direct: ws://" + WiFi.localIP().toString() + ":81");
  Serial.println("Connecting to PC Relay Server at ws://" + String(ws_host) + ":" + String(ws_port) + String(ws_path));
  flashLcd("Ready!", "Mode: " + String(structureLabels[mode]), 1500);
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) connectToWiFi();

  httpServer.handleClient();

  for (int i = 0; i < ACTIVE_SLOTS; i++) {
    scanSlot(i, false);
    webSocketServer.loop();         // keep the network responsive between readers
    webSocketClient.loop();
    handleButton();
  }
  refreshLcd();
}
