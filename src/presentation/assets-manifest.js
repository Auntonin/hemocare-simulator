'use strict';

/**
 * HemoCare Modular Asset & Room Manifest
 * Add new rooms, swap background PNG/SVG paths, or register new characters here.
 */
window.HemoManifest = {
  rooms: {
    hub: {
      id: 'hub',
      order: 0,
      title: 'โถงธนาคารเลือด',
      subtitle: 'HOSPITAL BLOOD BANK HUB',
      bg: 'assets/scenes/vn-hub-reception.png',
      speaker: 'nurse',
      helpText: 'เลือกห้องที่ต้องการเข้าปฏิบัติงาน หรือกดปุ่มตัวเลข 1-5 เพื่อสลับห้องได้ทันที',
      hotspots: [
        { id: 'go-donor', targetRoom: 'donor', x: 14, y: 54, tag: 'ROOM 01', label: 'รับบริจาค',
          highlight: 'polygon(7% 43%, 12% 43%, 18% 53%, 23% 54%, 25% 50%, 43% 52%, 45% 57%, 45% 70%, 22% 80%, 22% 63%, 3% 64%, 3% 53%)' },
        { id: 'go-lab', targetRoom: 'lab', x: 37, y: 40, tag: 'ROOM 02', label: 'ห้องแล็บ',
          highlight: 'polygon(24% 19%, 43% 17%, 51% 22%, 51% 64%, 45% 67%, 45% 57%, 24% 51%)' },
        { id: 'go-stock', targetRoom: 'lab', zone: 'stock', x: 58, y: 50, tag: 'STOCK', label: 'คลังเลือด',
          highlight: 'polygon(51.4% 30%, 63.6% 29.4%, 65.2% 30.5%, 65.1% 64.5%, 63.5% 65.2%, 52% 64%, 51.4% 61%)' },
        { id: 'go-desk', targetRoom: 'desk', x: 76, y: 47, tag: 'ROOM 03', label: 'จ่ายเลือด',
          highlight: 'polygon(68.5% 28%, 82.5% 27.3%, 83% 50.6%, 85% 52.4%, 84.5% 63.5%, 82.7% 65%, 65.5% 64.7%, 65.5% 52%, 68.5% 51%)' },
        { id: 'go-ward', targetRoom: 'ward', x: 92, y: 34, tag: 'ROOM 04', label: 'หอผู้ป่วย',
          highlight: 'polygon(90% 28.5%, 97.6% 28.5%, 97.6% 35%, 100% 46%, 100% 71%, 85.4% 70.4%, 89.9% 54%, 91% 42%, 90% 35%)' },
      ],
    },
    donor: {
      id: 'donor',
      order: 1,
      title: 'ห้องรับบริจาคเลือด',
      subtitle: 'STATION 01 · DONOR SCREENING',
      bg: 'assets/scenes/vn-donor.png',
      speaker: 'nurse',
      helpText: 'ตรวจอายุ น้ำหนัก และเอกสารยินยอม จากนั้นเลือกปริมาณถุงหรือส่งวัดซ้ำให้ถูกต้อง',
      hotspots: [
        { id: 'desk', x: 30, y: 47, tag: 'SCREENING', label: 'โต๊ะคัดกรอง', dialogueKey: 'donorDesk' },
        { id: 'chair', x: 76, y: 49, tag: 'COLLECTION', label: 'เก้าอี้บริจาค', dialogueKey: 'donorChair', zone: 'donor-recovery' },
      ],
    },
    lab: {
      id: 'lab',
      order: 2,
      title: 'ห้องแล็บและคลังเลือด',
      subtitle: 'STATION 02 · LAB & COLD CHAIN',
      bg: 'assets/scenes/vn-lab.png',
      speaker: 'lab',
      helpText: 'กดแยกส่วนถุงเลือดที่รับมา แล้วรอผลตรวจตามเวลาจำลองเพื่อนำเข้าคลัง',
      hotspots: [
        { id: 'centrifuge', x: 26, y: 51, tag: 'CENTRIFUGE', label: 'เครื่องปั่นแยกส่วน', dialogueKey: 'labCentrifuge' },
        { id: 'fridge', x: 83, y: 49, tag: 'COLD STORAGE', label: 'ตู้แช่คลังเลือด', dialogueKey: 'labFridge', zone: 'stock' },
      ],
    },
    desk: {
      id: 'desk',
      order: 3,
      title: 'โต๊ะจ่ายเลือด',
      subtitle: 'STATION 03 · CROSSMATCH & ISSUE',
      bg: 'assets/scenes/vn-desk.png',
      speaker: 'nurse',
      helpText: 'เลือกถุงเลือดที่หมู่และชนิดตรงกับใบขอ กดจองและตรวจ แล้วจ่ายเมื่อผลพร้อม',
      hotspots: [
        { id: 'monitor', x: 30, y: 48, tag: 'CROSSMATCH', label: 'จอตรวจความเข้ากัน', dialogueKey: 'deskMonitor' },
        { id: 'cooler', x: 68, y: 54, tag: 'DISPATCH', label: 'กล่องส่งเลือด', dialogueKey: 'deskCooler' },
      ],
    },
    ward: {
      id: 'ward',
      order: 4,
      title: 'หอผู้ป่วย',
      subtitle: 'STATION 04 · BEDSIDE WARD',
      bg: 'assets/scenes/vn-ward.png',
      speaker: 'nurse',
      helpText: 'ยืนยันตัวตนผู้ป่วยข้างเตียงก่อนเริ่มให้เลือด และบันทึกส่งต่อทันทีหากพบเหตุผิดปกติ',
      hotspots: [
        { id: 'monitor', x: 26, y: 40, tag: 'VITALS', label: 'จอมอนิเตอร์ชีพจร', dialogueKey: 'wardMonitor' },
        { id: 'bed', x: 51, y: 59, tag: 'BEDSIDE', label: 'เตียงผู้ป่วย', dialogueKey: 'wardBed' },
      ],
    },
  },

  casePortraits: {
    'D-101': 'donor',
    'D-102': 'donor-alt',
    'D-103': 'donor-thanakorn',
    'D-104': 'donor-napha',
    'P-201': 'patient',
    'P-202': 'patient-alt',
    'P-203': 'patient-metha',
    'P-204': 'patient-rin',
  },

  characters: {
    nurse: {
      id: 'nurse',
      name: 'พี่กานต์ · พยาบาลเวร',
      role: 'ผู้ประสานงานธนาคารเลือด',
    },
    donor: {
      id: 'donor',
      name: 'ผู้บริจาคในคิว',
      role: 'จุดคัดกรองและรับบริจาค',
    },
    'donor-alt': { name: 'ผู้บริจาคในคิว', role: 'จุดคัดกรองและรับบริจาค' },
    'donor-thanakorn': { name: 'ธนกร', role: 'ผู้มาบริจาคเลือด' },
    'donor-napha': { name: 'นภา', role: 'ผู้มาบริจาคเลือด' },
    lab: {
      id: 'lab',
      name: 'นักเทคนิคการแพทย์ต้น',
      role: 'ห้องปฏิบัติการและคลังเลือด',
    },
    patient: {
      id: 'patient',
      name: 'ผู้ป่วยหอใน',
      role: 'จุดเฝ้าระวังข้างเตียง',
    },
    'patient-alt': { name: 'ผู้ป่วยหอใน', role: 'จุดเฝ้าระวังข้างเตียง' },
    'patient-metha': { name: 'เมธา', role: 'ผู้ป่วยในหอ' },
    'patient-rin': { name: 'ริน', role: 'ผู้ป่วยในหอ' },
  },

  dialogues: {
    welcome: {
      speaker: 'nurse',
      text: 'สวัสดีค่ะ เวรเช้าเริ่มแล้ว เลือกจุดงานในโถงหรือเปิดแผนที่ แล้วดูเคสได้จากสมุดงานนะคะ',
    },
    room_hub: {
      speaker: 'nurse',
      text: 'จากโถงนี้ไปได้ทุกจุดค่ะ คลังเลือดอยู่ที่ตู้แช่ ส่วนหอผู้ป่วยอยู่ตามป้ายรูปเตียงทางขวา',
    },
    room_donor: {
      speaker: 'nurse',
      text: 'นี่คือจุดคัดกรองค่ะ เลือกชื่อในสมุดงานเพื่อเรียกผู้บริจาคเข้ามาคุย',
    },
    room_lab: {
      speaker: 'lab',
      text: 'ห้องแล็บพร้อมทำงานครับ เปิดคิวแยกส่วนที่เครื่องปั่น หรือแตะตู้แช่เพื่อดูคลังเลือดทั้งสามโซน',
    },
    room_desk: {
      speaker: 'nurse',
      text: 'โต๊ะจ่ายเลือดค่ะ อย่าลืมเช็กหมู่เลือด ABO/Rh และชนิดส่วนประกอบเลือดให้ตรงใบขอก่อนกดจองนะคะ',
    },
    room_ward: {
      speaker: 'nurse',
      text: 'เลือกใบเคสจากสมุดงานเพื่อคุยกับผู้ป่วยที่เตียงค่ะ',
    },
    donorDesk: {
      speaker: 'nurse',
      text: 'ที่โต๊ะคัดกรอง: ผู้บริจาคอายุ 17 ปีต้องมีใบยินยอมผู้ปกครอง และถ้าน้ำหนักต่ำกว่า 50 กก. ให้เลือกถุง 350 mL ค่ะ',
    },
    donorChair: {
      speaker: 'nurse',
      text: 'ดูรายชื่อคนที่บริจาคแล้วตรงนี้ค่ะ เลือกเคสเพื่อดูความดันหลังบริจาคและเวลาที่พัก',
    },
    labCentrifuge: {
      speaker: 'lab',
      text: 'เครื่องปั่นแยกส่วนความเร็ว 3200 RPM พร้อมปั่นแยก RBC, PLT และ FFP แล้วครับ',
    },
    labFridge: {
      speaker: 'lab',
      text: 'ถุงสีแดงคือเม็ดเลือดแดงครับ ถุงสีเหลืองในตู้เย็นคือพลาสมาที่ละลายแล้ว ส่วนพลาสมาที่ยังแช่แข็งดูได้ในรายการตู้แช่แข็ง',
    },
    deskMonitor: {
      speaker: 'nurse',
      text: 'เลือกถุงตามชนิดส่วนประกอบเลือดค่ะ เม็ดเลือดแดงกับพลาสมาใช้เกณฑ์จับคู่คนละแบบ ส่วนเกล็ดเลือดให้เลือกหมู่เดียวกันก่อน',
    },
    deskCooler: {
      speaker: 'nurse',
      text: 'กล่องควบคุมอุณหภูมิพร้อมส่งขึ้นหอผู้ป่วยทันทีที่ผลตรวจความเข้ากันพร้อมค่ะ',
    },
    wardMonitor: {
      speaker: 'nurse',
      text: 'สัญญาณชีพผู้ป่วยปกติ HR 78 BPM, SpO2 99% คอยเฝ้าระวังหลังเริ่มให้เลือดอย่างใกล้ชิดนะคะ',
    },
    wardBed: {
      speaker: 'nurse',
      text: 'เลือกผู้ป่วยที่ต้องการคุยด้วยจากรายการของหอผู้ป่วยค่ะ',
    },
    case_donor: { speaker: 'donor', text: 'สวัสดี นี่ใบคัดกรองที่กรอกไว้' },
    case_patient: { speaker: 'patient', text: 'คุณพยาบาล ช่วยดูใบเคสให้หน่อยได้ไหม' },
    case_lab: { speaker: 'lab', text: 'เปิดใบงานของถุงนี้แล้วครับ ดูเวลาเก็บและเลือกวิธีแยกส่วนได้เลย' },
    case_order: { speaker: 'nurse', text: 'เปิดใบขอแล้วค่ะ ตรวจรายละเอียดของเคสก่อนเลือกถุงเลือดนะคะ' },
    case_alert: { speaker: 'patient', text: 'คุณพยาบาล ช่วยมาดูอาการหน่อย' },
  },
};
