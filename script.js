// ==========================================
// 1. ตั้งค่าและตัวแปรหลัก (Config & DOM Elements)
// ==========================================
const SHEET_CSV_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vR34HPVqZRQ3GB8WZtPIJeOfYis7QL-HedYUSxL-mudVUp5NllrccaTCa0_bm1h2_uFjgGmp4VjSv16/pub?gid=0&single=true&output=csv";

// ชุดค่า Norm สำหรับงานเอกชน และ งานรัฐบาล
const NORM_PRESETS = {
  private: {
    label: "เอกชน",
    rawMat: 27,
    loss: 10,
    connection: 7,
    shopDwg: 1.5,
    fabrication: 14.5,
    erection: 12,
    transport: 1.5
  },
  government: {
    label: "รัฐบาล",
    rawMat: 27,
    loss: 10,
    connection: 7,
    shopDwg: 1.5,
    fabrication: 12,
    erection: 10,
    transport: 1.5
  }
};

let steelData = []; // เก็บข้อมูลทั้งหมดจาก Google Sheets

const shapeSelect = document.getElementById("shape");
const sectionSelect = document.getElementById("section");
const weightInput = document.getElementById("weight");
const paintAreaInput = document.getElementById("paintarea");
const lengthInput = document.getElementById("length");
const calcModeSelect = document.getElementById("calcMode");
const projectTypeSelect = document.getElementById("projectType");

// ==========================================
// 2. ฟังก์ชันช่วยจัดการข้อมูล (Helpers)
// ==========================================
// ปัดขึ้น (Roundup) เป็นทศนิยม 1 ตำแหน่ง แต่แสดงผล 2 ตำแหน่ง
function roundUp1DecShow2(num) {
  return (Math.ceil((num * 10).toFixed(6)) / 10).toFixed(2);
}

// จัดรูปแบบตัวเลขให้มีลูกน้ำคั่นหลักพันและทศนิยม 2 ตำแหน่ง
function formatNumber(num) {
  return num.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

// แปลงข้อความ CSV เป็น Array of Objects
function parseCSV(text) {
  const lines = text.trim().split(/\r?\n/);
  const headers = lines[0].split(",").map(h => h.trim().toLowerCase());

  return lines.slice(1).map(line => {
    const values = line.split(",").map(v => v.trim());
    const obj = {};
    headers.forEach((header, index) => {
      obj[header] = values[index];
    });
    obj.weight = parseFloat(obj.weight) || 0;
    obj.paintarea = parseFloat(obj.paintarea) || 0;
    return obj;
  }).filter(item => item.shape && item.section); // กรองแถวว่างออก
}

// ==========================================
// 3. โหลดข้อมูลและจัดการ Dropdown (Google Sheets)
// ==========================================
async function loadDataFromGoogleSheet() {
  try {
    // ใส่ timestamp กันเบราว์เซอร์จำค่าเก่า (cache)
    const response = await fetch(`${SHEET_CSV_URL}&t=${Date.now()}`);
    const csvText = await response.text();
    steelData = parseCSV(csvText);

    initShapeDropdown();
  } catch (error) {
    console.error("โหลดข้อมูลไม่สำเร็จ:", error);
    alert("ไม่สามารถดึงข้อมูลจาก Google Sheets ได้ กรุณาตรวจสอบลิงก์ CSV");
  }
}

function initShapeDropdown() {
  const uniqueShapes = [...new Set(steelData.map(item => item.shape))];
  shapeSelect.innerHTML = "";

  uniqueShapes.forEach(shape => {
    const option = document.createElement("option");
    option.value = shape;
    option.textContent = shape;
    shapeSelect.appendChild(option);
  });

  loadSections();
}

function loadSections() {
  const selectedShape = shapeSelect.value;
  const filtered = steelData.filter(item => item.shape === selectedShape);

  sectionSelect.innerHTML = "";
  filtered.forEach(item => {
    const option = document.createElement("option");
    option.value = item.section;
    option.textContent = item.section;
    option.dataset.weight = item.weight;
    option.dataset.paintarea = item.paintarea;
    sectionSelect.appendChild(option);
  });

  updateSpecs();
}

function updateSpecs() {
  const selectedOption = sectionSelect.options[sectionSelect.selectedIndex];
  weightInput.value = selectedOption ? selectedOption.dataset.weight : "";
  paintAreaInput.value = selectedOption ? selectedOption.dataset.paintarea : "";
}

// ==========================================
// 4. จัดการค่า Norm และคำนวณราคา Material, Labour & Total Rate (การ์ดขวา)
// ==========================================
function applyNormPreset() {
  const type = projectTypeSelect ? projectTypeSelect.value : "private";
  const preset = NORM_PRESETS[type];
  if (!preset) return;

  const setVal = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.value = val;
  };

  setVal("rawMat", preset.rawMat);
  setVal("loss", preset.loss);
  setVal("connection", preset.connection);
  setVal("shopDwg", preset.shopDwg);
  setVal("fabrication", preset.fabrication);
  setVal("erection", preset.erection);
  setVal("transport", preset.transport);

  updateCostBreakdown();
}

function updateCostBreakdown() {
  const mode = calcModeSelect ? calcModeSelect.value : "mode2";
  const type = projectTypeSelect ? projectTypeSelect.value : "private";
  const p = NORM_PRESETS[type] || NORM_PRESETS.private;

  const getVal = (id) => {
    const el = document.getElementById(id);
    return el ? (parseFloat(el.value) || 0) : 0;
  };

  const rawMat = getVal("rawMat");
  const loss = getVal("loss");
  const connection = getVal("connection");
  const shopDwg = getVal("shopDwg");
  const fabrication = getVal("fabrication");
  const erection = getVal("erection");
  const transport = getVal("transport");

  // คำนวณต้นทุนเนื้อเหล็กฐาน: Raw * (1 + (Loss + Con) / 100)
  const baseMaterial = rawMat * (1 + (loss + connection) / 100);

  let material = 0;
  let labour = 0;

  if (mode === "mode1") {
    // Mode 1: (Raw+Loss+Con) + Shop + Fab = Mat | Erec + Trans = Labour
    material = baseMaterial + shopDwg + fabrication;
    labour = erection + transport;
  } else {
    // Mode 2: (Raw+Loss+Con) = Mat | Shop + Fab + Erec + Trans = Labour
    material = baseMaterial;
    labour = shopDwg + fabrication + erection + transport;
  }

  // ปัดขึ้น 1 ตำแหน่ง แสดง 2 ตำแหน่ง
  const matRounded = parseFloat(roundUp1DecShow2(material));
  const labRounded = parseFloat(roundUp1DecShow2(labour));
  const totalRate = matRounded + labRounded;

  const matEl = document.getElementById("material");
  const labEl = document.getElementById("labour");
  const totalRateEl = document.getElementById("totalRate");

  if (matEl) matEl.value = matRounded.toFixed(2);
  if (labEl) labEl.value = labRounded.toFixed(2);
  if (totalRateEl) totalRateEl.value = totalRate.toFixed(2);

  // อัปเดตป้าย Norm หลังหัวข้อแต่ละช่อง (ดัก null กัน Error)
  const norms = {
    "norm-rawMat": `(Norm ${p.label}: ${p.rawMat} THB/kg)`,
    "norm-loss": `(Norm ${p.label}: ${p.loss}%)`,
    "norm-connection": `(Norm ${p.label}: ${p.connection}%)`,
    "norm-shopDwg": `(Norm ${p.label}: ${p.shopDwg} THB/kg)`,
    "norm-fabrication": `(Norm ${p.label}: ${p.fabrication} THB/kg)`,
    "norm-erection": `(Norm ${p.label}: ${p.erection} THB/kg)`,
    "norm-transport": `(Norm ${p.label}: ${p.transport} THB/kg)`
  };

  Object.entries(norms).forEach(([id, text]) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  });
}

// ==========================================
// 5. คำนวณน้ำหนักรวม พื้นที่ทาสี และราคารวม (การ์ดซ้าย)
// ==========================================
function calculate() {
  const weight = parseFloat(weightInput.value) || 0;
  const length = parseFloat(lengthInput.value) || 0;
  const paintarea = parseFloat(paintAreaInput.value) || 0;

  const matEl = document.getElementById("material");
  const labEl = document.getElementById("labour");
  const matRate = matEl ? (parseFloat(matEl.value) || 0) : 0;
  const labRate = labEl ? (parseFloat(labEl.value) || 0) : 0;

  const totalWeight = weight * length;
  const totalPaintArea = paintarea * length;

  const totalMatCost = totalWeight * matRate;
  const totalLabCost = totalWeight * labRate;
  const grandTotal = totalMatCost + totalLabCost;

  const resultEl = document.getElementById("result");
  if (resultEl) {
    resultEl.innerHTML = `
      Total Weight: ${formatNumber(totalWeight)} kg | Total Paint: ${formatNumber(totalPaintArea)} m²<br>
      Material Cost: ${formatNumber(totalMatCost)} THB | Labour Cost: ${formatNumber(totalLabCost)} THB<br>
      <strong>Total Price: ${formatNumber(grandTotal)} THB</strong>
    `;
  }
}

// ==========================================
// 6. ผูก Event และเริ่มทำงาน (Events & Init)
// ==========================================
if (shapeSelect) shapeSelect.addEventListener("change", loadSections);
if (sectionSelect) sectionSelect.addEventListener("change", updateSpecs);

document.querySelectorAll(".cost-input").forEach(input => {
  input.addEventListener("input", updateCostBreakdown);
});

if (calcModeSelect) {
  calcModeSelect.addEventListener("change", updateCostBreakdown);
}

if (projectTypeSelect) {
  projectTypeSelect.addEventListener("change", applyNormPreset);
}

// เริ่มโหลดข้อมูลและคำนวณครั้งแรกตอนเปิดหน้าเว็บ
loadDataFromGoogleSheet();
applyNormPreset();