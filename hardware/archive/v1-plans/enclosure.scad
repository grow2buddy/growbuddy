// enclosure.scad — 作业钟外壳（第一版，切片前需核对配合）
// 尺寸来源：微雪 ESP32-S3-LCD-2.8B 官方图纸
//   可见显示区  43.2 × 57.6   (480×640，2.8")
//   屏玻璃      45.9 × 65.2
//   PCB         47.9 × 66.7   (M2 孔四角)
// 用 OpenSCAD 打开，F6 渲染后导出 STL，用 Cura/PrusaSlicer 切片。

/* [显示] */
part = "both";      // "front" | "back" | "both" | "base"
tilt = true;        // 后倾 15°，坐着看更舒服

/* [主要尺寸] */
W = 61.0;           // 外形宽（板 47.9 + 两侧各 6.5）
H = 101.0;          // 外形高
D = 26.0;           // 外形深

plate_t = 3.0;      // 前面板厚
win_w = 43.6;       // 开窗（比可见区大 0.4，遮住边缘）
win_h = 58.0;
win_top = 8.0;      // 开窗距顶

pocket_w = 49.6;    // 内腔（板 47.9 + 单边 0.85 间隙）
pocket_h = 68.4;
pocket_z0 = 25.0;   // 内腔底（板底 27.3 再留 2.3 给排线）
pocket_d = 20.0;

key_dia = 26.0;     // 大键开孔
key_z = 17.0;

base_h = 12.0;      // 底座高，底部留空给 Type-C 出线

r = 3.0;            // 圆角

module rbox(w, h, d, rr) {
  // 简化圆角：只倒竖边，省得依赖 minkowski（慢）
  hull() {
    for (x = [-w/2+rr, w/2-rr]) for (y = [rr, d-rr])
      translate([x, y, 0]) cylinder(r = rr, h = h, $fn = 24);
  }
}

// ---------------- 主体（前面板 + 侧壁） ----------------
module body() {
  difference() {
    rbox(W, H, D, r);

    // 内腔：从前面板背面往后掏
    translate([-pocket_w/2, plate_t, pocket_z0])
      cube([pocket_w, pocket_d, pocket_h]);

    // 开窗
    translate([-win_w/2, -1, H - win_top - win_h])
      cube([win_w, plate_t + 2, win_h]);

    // 大键孔
    translate([0, -1, key_z])
      rotate([-90, 0, 0])
        cylinder(d = key_dia, h = plate_t + 2, $fn = 64);

    // 底部 Type-C 出线口（插头从这里往下走）
    translate([-6, plate_t + 2, -1])
      cube([12, D - plate_t, 6]);

    // 底面散热/排水槽，顺手减重
    for (x = [-22, -11, 0, 11, 22])
      translate([x - 1.2, 4, -1]) cube([2.4, D - 10, 4]);
  }
}

// ---------------- 后盖 ----------------
module back() {
  difference() {
    union() {
      translate([0, D - 2.4, 0]) rbox(W, H, 2.4, r);
      // 四个螺丝柱，从后面往前面打
      for (x = [-W/2 + 5, W/2 - 5])
        for (z = [6, H - 6])
          translate([x, D - 2.4 - 4, z - 4])
            cylinder(d = 7, h = 4.6, $fn = 24);
    }
    // 螺丝过孔（M3 自攻，先打 2.6 底孔）
    for (x = [-W/2 + 5, W/2 - 5])
      for (z = [6, H - 6])
        translate([x, D - 8, z - 4])
          cylinder(d = 2.6, h = 8, $fn = 24);
  }
}

// ---------------- 底座（15° 斜面） ----------------
module base() {
  // 前高后低，机身坐上来自动后倾
  hull() {
    translate([-W/2, 0, 0]) cube([W, 6, base_h]);
    translate([-W/2, D - 6, 0]) cube([W, 6, base_h - 8]);
  }
}

// ---------------- 键帽 ----------------
module keycap() {
  difference() {
    union() {
      cylinder(d = key_dia - 0.6, h = 5.4, $fn = 64);
      translate([0, 0, 5.4]) sphere(d = key_dia - 3, $fn = 48);
    }
    translate([0, 0, 2.2])
      cylinder(d = 6.2, h = 6, $fn = 24);   // 装轴的孔（或塞一段 6mm 的柱）
  }
}

// ---------------- 摆放 ----------------
module placed() {
  if (tilt) {
    translate([0, 0, base_h])
      rotate([-15, 0, 0])
        children();
  } else {
    translate([0, 0, base_h]) children();
  }
}

if (part == "both" || part == "front") {
  placed() body();
  // 键帽单独打，装好后从正面塞进去
  translate([0, plate_t + 2, key_z]) rotate([90, 0, 0]) keycap();
}
if (part == "both" || part == "back") placed() back();
if (part == "both" || part == "base") base();

// 说明：
// 1. 内腔底面留 2.3mm 给排线，板子靠背面泡沫垫压向前面板，不打 M2 螺丝——
//    官方图纸没标孔距，靠压紧更保险。泡沫垫用 3mm 厚的 EVA，贴在后盖内侧。
// 2. Type-C 在板的底边，所以机身抬高 12mm，插头从底下拐出去，线贴桌面走到桌后。
// 3. 想塞电池（MX1.25 座）就得把 2×12 排针整个拆掉、改从焊盘飞线，
//    深度 26mm 刚好够一块 603048（约 30×48×6）。
