'use strict';

window.HemoDemo = (() => {
  const orderId = 'P-201';
  const unitId = 'RBC-010';
  const work = '#work-dialog';
  const desk = '[data-hotspot-id="go-desk"]';
  const caseButton = `[data-case="${orderId}"]`;
  const action = (type) => `[data-action="${type}"][data-id="${orderId}"]`;

  function getStep({ order, room, activeCase, workOpen, mapOpen, clockOpen, speed, unit }) {
    if (order.status === 'complete') return { text: 'P-201 สำเร็จแล้ว · เตรียมกลับสไลด์ 7' };
    if (order.status === 'monitoring') {
      if (clockOpen && !speed) return { text: 'เลือก 1× เพื่อเดินเวลาเฝ้าระวัง', target: '[data-clock-speed="1"]' };
      if (!speed) return {
        text: 'กด P หรือเดินเวลาต่อให้ครบ 5 นาทีจำลอง',
        target: workOpen ? '#demo-resume' : '#btn-clock',
        resumeInWork: workOpen,
      };
      return { text: 'กำลังเฝ้าระวัง · รอเคสเปลี่ยนเป็นสำเร็จ', target: workOpen ? '#room-drawer .tag.monitoring' : '#btn-clock' };
    }
    if (order.status === 'issued') {
      if (room === 'desk' && workOpen && activeCase === orderId) {
        return { text: 'ไปดูเคสเดิมที่หอผู้ป่วย', target: `[data-nav-case="${orderId}"]` };
      }
      if (room !== 'ward') return {
        text: 'ไปหอผู้ป่วยจากแผนที่ หรือกด 5',
        target: mapOpen ? '#map-dialog [data-nav-room="ward"]' : '#btn-map',
      };
      if (!workOpen) return { text: 'เปิดสมุดงานของหอผู้ป่วย', target: '#btn-tasks' };
      if (activeCase !== orderId) return { text: 'เปิดเคส P-201 ที่หอผู้ป่วย', target: `${work} ${caseButton}` };
      return { text: 'ยืนยันตัวตนและเริ่มให้เลือดในเกม', target: action('start') };
    }

    if (room !== 'desk') return {
      text: 'ไปโต๊ะจ่ายเลือด หรือกด 4',
      target: mapOpen ? '#map-dialog [data-nav-room="desk"]' : room === 'hub' ? desk : '#btn-map',
    };
    if (!workOpen) return { text: 'เปิดสมุดงานของโต๊ะจ่ายเลือด', target: '#btn-tasks' };
    if (activeCase !== orderId) return { text: 'เปิดใบขอฉุกเฉิน P-201', target: `${work} ${caseButton}` };
    if (order.status === 'ready') return { text: 'พร้อมจ่ายแล้ว · กดจ่ายให้หอผู้ป่วย', target: action('issue') };
    if (unit !== unitId) return { text: 'เลือกถุงที่แนะนำ RBC-010', target: `[data-unit="${unitId}"]` };
    return { text: 'จอง RBC-010 สำหรับ P-201', target: action('reserve') };
  }

  function allows(command, order) {
    if (command.type === 'advance') return order.status === 'monitoring';
    if (command.id !== orderId) return false;
    return (command.type === 'reserve' && command.value === unitId && order.status === 'waiting') ||
      (command.type === 'issue' && order.status === 'ready') ||
      (command.type === 'start' && order.status === 'issued');
  }

  return { orderId, getStep, allows };
})();
