# UML และโครงสร้าง OOP ของ HemoCare

อ้างอิงเอกสารออกแบบโครงการ `core-project-detail.md` หัวข้อ Strict OOP, ตารางคลาส, State Machine และ Sequence Diagrams บรรทัด 130–159 และข้อกำหนดสถาปัตยกรรมบรรทัด 207–245

| แผนภาพ | ใช้อธิบาย | ไฟล์แก้ไข |
| --- | --- | --- |
| [Class Current · ภาพรวมเกมที่รันได้](diagrams/classes-current.svg) | อ่านจากบนลงล่าง เริ่มที่หน้าจอ ผ่าน Facade และเอนจิน ลงไปถึงผู้บริจาคและคลัง | [Mermaid](diagrams/classes-current.mmd) |
| [Class Current · คลังและถุงเลือด](diagrams/classes-current-inventory.svg) | ความสัมพันธ์แบบประกอบ พร้อมคลาสย่อยของถุงเลือดและตู้เก็บ | [Mermaid](diagrams/classes-current-inventory.mmd) |
| [Class Current · กฎและการสร้างออบเจ็กต์](diagrams/classes-current-services.svg) | Factory, การคัดกรอง การคำนวณคะแนน และนโยบายเลือกถุง | [Mermaid](diagrams/classes-current-services.mmd) |
| [Class Target · เอนจินและการบันทึก](diagrams/classes-target.svg) | แบบเป้าหมายตาม Core Project ส่วนคำสั่ง เหตุการณ์ และ Repository | [Mermaid](diagrams/classes-target.mmd) |
| [Class Target · คลาสและกฎโดเมน](diagrams/classes-target-domain.svg) | แบบเป้าหมายตาม Core Project ส่วนคลัง สถานะของถุงเลือด และ interface ของกฎ | [Mermaid](diagrams/classes-target-domain.mmd) |
| [State Machine ของถุงเลือด](diagrams/blood-unit-state.svg) | จากเก็บเลือดรวมไปกักผล พร้อมใช้ จอง จ่าย และปลายทางหมดอายุหรือคัดออก | [Mermaid](diagrams/blood-unit-state.mmd) |
| [Sequence Diagram จองและจ่ายเลือด](diagrams/issue-sequence.svg) | โฟลว์ฉุกเฉินและปกติ รวมเส้นตายเริ่มใช้ที่หอผู้ป่วย | [Mermaid](diagrams/issue-sequence.mmd) |

## อ้างอิงโค้ดสำหรับอธิบาย OOP

- **Encapsulation** Donor และ BloodUnit เก็บสถานะใน private fields และเปลี่ยนสถานะผ่านเมธอดของคลาส [Donor](../src/domain/donor.js) · [BloodUnit](../src/domain/blood-unit.js)
- **Inheritance และ Polymorphism** ผลิตภัณฑ์เลือดและตู้เก็บมีคลาสลูกตามชนิด คลังเรียกพฤติกรรมผ่านเมธอดร่วม [BloodUnit](../src/domain/blood-unit.js) · [BloodInventory](../src/domain/blood-inventory.js)
- **Composition และ Strategy** คลังประกอบด้วยตู้สามแบบ และเลือกนโยบายจัดสรรได้สามแบบ [BloodInventory](../src/domain/blood-inventory.js) · [นโยบายจัดสรร](../src/domain/clinical-rules.js)
- **Facade และ Replay** หน้าจอส่งคำสั่งให้ GameEngineFacade อ่าน snapshot และใช้ประวัติคำสั่งเปิดเวรเดิม [Engine](../src/application/engine.js)

Collected ใน State Machine คือสถานะของเลือดรวมก่อนแยกส่วน เมื่อแยกแล้วจึงสร้าง BloodUnit แยกตามผลิตภัณฑ์ เวลาจ่ายตามใบขอและเวลาเริ่มใช้หลังจ่ายมีเส้นตายคนละชุด

Class Diagram เป้าหมายแสดงข้อกำหนดที่ยังต้องพัฒนา ได้แก่ TypeScript interfaces, คลาสคำสั่ง, EventBus, IndexedDB ผ่าน Dexie/Zod และ React bridge เกมปัจจุบันใช้คำสั่ง JavaScript, snapshot แบบอ่านอย่างเดียว และ localStorage แผนภาพคลาสของเกมที่รันได้อ้างอิงโค้ด JavaScript ชุดนี้
