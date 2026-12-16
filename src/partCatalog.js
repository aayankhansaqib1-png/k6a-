import engineData from './engineData.json';

// Build reverse lookup: objectName -> collectionName
const objectToCollection = {};
for (const [colName, names] of Object.entries(engineData.collections)) {
  for (const name of names) {
    objectToCollection[name] = colName;
  }
}

export const HOUSING_OBJECTS = new Set([
  'k6a_cylinder_block',
  'k6a_bedplate',
  'k6a_cylinder_head',
  'k6a_oil_pan',
  'k6a_timing_cover',
  'k6a_valve_cover',
  'cam_cap_1', 'cam_cap_2', 'cam_cap_3', 'cam_cap_4',
  'cam_cap_5', 'cam_cap_6', 'cam_cap_7', 'cam_cap_8',
]);

export const ACCESSORY_OBJECTS = new Set(engineData.collections['06_External_Accessories']);

// Exact disassembly vectors in Three.js Y-up meters (X = crank axis, +Y = up, -Z = intake, +Z = exhaust)
export function getExplodeOffset(name) {
  // Top covers & ignition (+Y up)
  if (name.startsWith('ignition_coil_')) return [0, 0.34, 0];
  if (name === 'oil_filler_cap') return [0, 0.32, 0];
  if (name === 'k6a_valve_cover' || name.startsWith('bolt_valve_cover_')) return [0, 0.27, 0];

  // Cam caps & camshafts (+Y upper head tier)
  if (name.startsWith('cam_cap_') || name.startsWith('bolt_cam_cap_')) return [0, 0.20, 0];
  if (name === 'camshaft_intake' || name === 'camshaft_exhaust') return [0, 0.16, 0];

  // Cylinder head, valvetrain, spark plugs, head bolts & oil gallery head (+Y mid tier)
  if (
    name === 'k6a_cylinder_head' ||
    name === 'oil_gallery_head' ||
    name.startsWith('valve_') ||
    name.startsWith('lifter_') ||
    name.startsWith('spark_plug_')
  ) {
    return [0, 0.12, 0];
  }
  if (name.startsWith('bolt_head_')) return [0, 0.18, 0];
  if (name === 'k6a_head_gasket') return [0, 0.06, 0];

  // Bottom end: bedplate, oil pan, pickup, drain plug (-Y down)
  if (name === 'k6a_bedplate' || name.startsWith('main_bearing_lower_')) return [0, -0.10, 0];
  if (name.startsWith('bolt_main_') || name.startsWith('bolt_bedplate_')) return [0, -0.16, 0];
  if (name === 'oil_pickup_strainer' || name === 'oil_gallery_sump_to_pump') return [0, -0.17, 0];
  if (name === 'k6a_oil_pan' || name.startsWith('bolt_oilpan_') || name === 'oil_drain_plug') {
    return [0, -0.25, 0];
  }

  // Front accessory drive & timing system (-X forward)
  if (name === 'serpentine_belt') return [-0.26, 0, 0];
  if (name === 'pulley_crank' || name === 'pulley_water_pump' || name === 'pulley_alternator') {
    return [-0.22, 0, 0];
  }
  if (name === 'k6a_timing_cover' || name === 'crank_front_seal' || name.startsWith('bolt_timing_cover_')) {
    return [-0.15, 0, 0];
  }
  if (name.startsWith('oil_pump_')) return [-0.10, 0, 0];
  if (
    name === 'timing_chain' ||
    name.startsWith('sprocket_') ||
    name.startsWith('timing_guide_') ||
    name === 'timing_tensioner_hydraulic'
  ) {
    return [-0.07, 0, 0];
  }

  // Intake side accessories (-Z in Three.js = +Y in Blender)
  if (name === 'throttle_body') return [0.06, 0.12, -0.22];
  if (name === 'k6a_intake_manifold') return [0, 0.12, -0.16];
  if (name === 'fuel_rail') return [0, 0.17, -0.15];
  if (name.startsWith('injector_')) return [0, 0.14, -0.13];
  if (name === 'oil_filter') return [0, 0, -0.14];
  if (name === 'k6a_alternator') return [-0.06, 0, -0.15];

  // Exhaust & cooling side accessories (+Z in Three.js = -Y in Blender)
  if (name === 'k6a_exhaust_manifold') return [0, 0.12, 0.18];
  if (name === 'k6a_water_pump') return [-0.07, 0, 0.12];
  if (name === 'thermostat_housing') return [-0.03, 0.05, 0.13];

  // Rear drivetrain (+X rearward)
  if (name === 'k6a_flywheel' || name.startsWith('bolt_flywheel_')) return [0.16, 0, 0];
  if (name === 'k6a_starter_motor') return [0.10, -0.02, -0.12];

  // Core block, liners, crankshaft, pistons & rods stay anchored at center (0,0,0)
  return [0, 0, 0];
}

// Authentic Suzuki K6A (658cc inline-3 DOHC 12V) engineering specification lookup
export function getPartSpec(name) {
  const col = objectToCollection[name] || 'Suzuki K6A Assembly';
  const cleanSub = col.replace(/^\d+_/, '').replace(/_/g, ' ');

  if (name === 'k6a_cylinder_block') {
    return {
      title: 'Open-Deck Cylinder Block',
      subsystem: cleanSub,
      material: 'ADC12 Die-Cast Aluminum',
      description: 'Open-deck aluminum inline-3 block with cast-in iron sleeves, 4 upper main bearing saddles, and integral intake-side oil gallery.',
      specs: [
        ['Displacement', '658 cc (I3)'],
        ['Bore Pitch', '78.0 mm'],
        ['Deck Height', '190.0 mm'],
        ['Main Bore', '49.01 mm'],
      ],
    };
  }
  if (name.startsWith('liner_')) {
    return {
      title: `Cast-Iron Cylinder Liner #${name.slice(-1)}`,
      subsystem: cleanSub,
      material: 'Centrifugal Honed Cast Iron',
      description: 'Precision plateau-honed cast-in iron cylinder sleeve with lower retention grooves for aluminum bond integrity.',
      specs: [
        ['Bore ID', '68.01 mm'],
        ['Wall Thick.', '3.50 mm'],
        ['Liner Height', '145.0 mm'],
        ['Clearance', '0.025 mm/side'],
      ],
    };
  }
  if (name === 'k6a_bedplate') {
    return {
      title: 'Lower Crankcase Bedplate',
      subsystem: cleanSub,
      material: 'ADC12 Structural Aluminum',
      description: 'Rigid single-piece ladder-frame girdle integrating all 4 lower main bearing saddles for high-RPM bottom-end stiffness.',
      specs: [
        ['Main Saddles', '4 × 49.01 mm'],
        ['Main Bolts', '8 × M10 (55 Nm)'],
        ['Perimeter', '8 × M8 (23 Nm)'],
        ['Split Plane', 'Z = 0.00 mm'],
      ],
    };
  }
  if (name.startsWith('bolt_main_')) {
    return {
      title: `Main Journal Clamping Bolt #${name.split('_').pop()}`,
      subsystem: cleanSub,
      material: '10.9 Zinc-Plated Alloy Steel',
      description: 'High-tensile M10 × 65 mm JIS hex-flange bolt clamping the ladder-frame bedplate to the cylinder block main bulkheads.',
      specs: [
        ['Thread Size', 'M10 × 1.25'],
        ['Shank Length', '65.0 mm'],
        ['Tightening', '55 Nm'],
        ['Head Drive', '14 mm JIS Hex'],
      ],
    };
  }
  if (name.startsWith('bolt_bedplate_')) {
    return {
      title: `Bedplate Perimeter Bolt #${name.split('_').pop()}`,
      subsystem: cleanSub,
      material: '8.8 Zinc-Plated Steel',
      description: 'Perimeter crankcase sealing bolt securing the outer bedplate flange to the lower block skirt.',
      specs: [
        ['Thread Size', 'M8 × 1.25'],
        ['Shank Length', '35.0 mm'],
        ['Tightening', '23 Nm'],
        ['Head Drive', '12 mm JIS Hex'],
      ],
    };
  }
  if (name.startsWith('oil_gallery_')) {
    const labels = {
      oil_gallery_block: 'Block Internal Oil Galleries',
      oil_gallery_crankshaft: 'Crankshaft Cross-Drilled Passages',
      oil_gallery_head: 'Cylinder Head Cam Oil Galleries',
      oil_gallery_sump_to_pump: 'Sump-to-Pump Oil Circuit',
    };
    return {
      title: labels[name] || 'Internal Lubrication Passage',
      subsystem: 'Pressurized Lubrication Loop',
      material: 'Pressurized 5W-30 Oil Circuit',
      description: 'Continuous pressurized oil path from sump pickup strainer through the crank-driven trochoid pump to main bearings, crankpins, twin camshafts, and hydraulic chain tensioner.',
      specs: [
        ['Oil Spec', 'SAE 5W-30 API SN'],
        ['Pressure', '3.0–4.2 bar @ 4k'],
        ['Main Gallery', 'Ø10.0 mm Drilled'],
        ['Crank Drill', 'Ø4.5 mm Cross'],
      ],
    };
  }
  if (name === 'k6a_crankshaft') {
    return {
      title: 'Forged 3-Throw Crankshaft',
      subsystem: cleanSub,
      material: 'SCM440 Forged Chromoly Steel',
      description: '120° three-throw inline-3 crankshaft with 4 main journals, 6 counterweighted webs, cross-drilled oilways, front Woodruff snout, and 6-bolt flywheel flange.',
      specs: [
        ['Stroke', '60.4 mm (30.2 R)'],
        ['Firing Order', '1-3-2 (240° int.)'],
        ['Main Journal', '44.99 mm OD'],
        ['Rod Journal', '37.99 mm OD'],
      ],
    };
  }
  if (name.startsWith('main_bearing_')) {
    return {
      title: `Main Bearing Shell (${name.includes('upper') ? 'Upper' : 'Lower'} #${name.slice(-1)})`,
      subsystem: cleanSub,
      material: 'Tri-Metal Lead-Tin Babbitt',
      description: 'Precision steel-backed half-shell journal bearing. Upper shells include an internal circumferential oil groove and top feed hole.',
      specs: [
        ['Shell OD', '49.01 mm'],
        ['Journal ID', '44.99 mm'],
        ['Oil Clearance', '0.020–0.040 mm'],
        ['Width', '18.0 mm'],
      ],
    };
  }
  if (name.startsWith('thrust_washer_')) {
    return {
      title: `Crankshaft Thrust Washer (${name.includes('front') ? 'Front' : 'Rear'})`,
      subsystem: cleanSub,
      material: 'Phosphor Bronze Alloy',
      description: 'Half-moon axial thrust bearing with 5 radial oil grooves seated on Main Journal #3 to control crankshaft endplay.',
      specs: [
        ['Location', 'Main Journal #3'],
        ['Thickness', '2.50 mm'],
        ['Axial Endplay', '0.10–0.28 mm'],
        ['Oil Grooves', '5 Radial'],
      ],
    };
  }
  if (name.startsWith('piston_')) {
    return {
      title: `Slipper-Skirt Piston #${name.slice(-1)}`,
      subsystem: cleanSub,
      material: 'Hypereutectic Cast Aluminum',
      description: 'Lightweight slipper-skirt piston with 4 angled DOHC valve reliefs, 3 precision ring grooves, oil drain holes, and floating wrist-pin bosses.',
      specs: [
        ['Piston OD', '67.96 mm'],
        ['Comp. Height', '26.00 mm'],
        ['TDC Clearance', '0.50 mm to deck'],
        ['Pin Bore', '16.00 mm'],
      ],
    };
  }
  if (name.startsWith('conrod_cap_')) {
    return {
      title: `Connecting Rod Big-End Cap #${name.slice(-1)}`,
      subsystem: cleanSub,
      material: 'Forged Carbon Steel',
      description: 'Precision-mated lower big-end cap clamped to the forged connecting rod by twin M8 × 1.0 fine-thread cap bolts.',
      specs: [
        ['Big-End Bore', '41.00 mm'],
        ['Bolt Torque', '35 Nm (M8×1.0)'],
        ['Rod Bearing', '38.00 mm ID'],
        ['Cap Width', '18.0 mm'],
      ],
    };
  }
  if (name.startsWith('conrod_')) {
    return {
      title: `Forged I-Beam Connecting Rod #${name.slice(-1)}`,
      subsystem: cleanSub,
      material: 'Drop-Forged Chromoly Steel',
      description: 'High-strength forged I-beam connecting rod linking the 37.99 mm crankpin to the 16.0 mm floating wrist pin.',
      specs: [
        ['Center Length', '133.30 mm'],
        ['Rod/Stroke', '2.21 : 1'],
        ['Big-End Bore', '41.00 mm'],
        ['Small-End ID', '16.00 mm'],
      ],
    };
  }
  if (name.startsWith('rod_bearing_')) {
    return {
      title: `Connecting Rod Bearing #${name.slice(-1)}`,
      subsystem: cleanSub,
      material: 'Satin Lead-Tin Tri-Metal',
      description: 'Split rod journal bearing shell lubricated directly via the rotating cross-drilled crankshaft oil passage.',
      specs: [
        ['Shell OD', '41.00 mm'],
        ['Journal ID', '38.00 mm'],
        ['Oil Clearance', '0.020–0.044 mm'],
        ['Width', '16.0 mm'],
      ],
    };
  }
  if (name.startsWith('wrist_pin_') || name.startsWith('circlip_')) {
    return {
      title: name.startsWith('wrist_pin') ? `Hollow Wrist Pin #${name.slice(-1)}` : `Wrist Pin Circlip (${name.slice(-2).toUpperCase()})`,
      subsystem: cleanSub,
      material: 'Case-Hardened Chrome Steel',
      description: 'Full-floating 16.0 mm hollow piston pin retained bilaterally by spring-steel C-shaped snap-ring circlips.',
      specs: [
        ['Pin OD / ID', '16.0 / 10.0 mm'],
        ['Pin Length', '38.6 mm'],
        ['Retention', 'Dual Circlips'],
        ['Fit Type', 'Full-Floating'],
      ],
    };
  }
  if (name.startsWith('ring_')) {
    const rType = name.includes('top') ? 'Top Compression Ring' : name.includes('second') ? 'Second Napier Scraper' : 'Oil Control Ring';
    return {
      title: `${rType} (Cyl #${name.slice(-1)})`,
      subsystem: cleanSub,
      material: name.includes('top') ? 'Hard Chrome Steel' : 'Dark-Nitrided Alloy Steel',
      description: 'Precision low-tension K6A piston ring pack with staggered 120° end gaps for combustion sealing and oil scraping.',
      specs: [
        ['Ring OD', '68.00 mm'],
        ['End Gap', '0.30 mm'],
        ['Pack Heights', '1.0 / 1.2 / 2.0 mm'],
        ['Stagger', '120° Phased'],
      ],
    };
  }
  if (name === 'k6a_head_gasket') {
    return {
      title: 'Multi-Layer Steel (MLS) Head Gasket',
      subsystem: cleanSub,
      material: '3-Layer Embossed Spring Steel',
      description: '0.80 mm multi-layer steel combustion & coolant seal with fire rings, water jacket metering slots, and oil riser pass-through.',
      specs: [
        ['Thickness', '0.80 mm'],
        ['Bore Cutouts', '3 × 68.5 mm'],
        ['Head Bolts', '8 × M10 Clear'],
        ['Oil Feed', 'X=+98, Y=+50 mm'],
      ],
    };
  }
  if (name === 'k6a_cylinder_head') {
    return {
      title: 'DOHC 12-Valve Cylinder Head',
      subsystem: cleanSub,
      material: 'AC4B Cast Aluminum',
      description: 'Pent-roof 4-valve-per-cylinder DOHC head with ±22° canted valves, 3 central spark plug tubes, bifurcated ports, and 8 lower cam saddles.',
      specs: [
        ['Valve Layout', 'DOHC 12V (±22°)'],
        ['Intake / Exh', '25.5 / 21.5 mm'],
        ['Cam Spacing', '108.0 mm'],
        ['Deck Z-Base', '190.84 mm'],
      ],
    };
  }
  if (name.startsWith('bolt_head_')) {
    return {
      title: `Cylinder Head Bolt #${name.split('_').pop()}`,
      subsystem: cleanSub,
      material: '10.9 Zinc-Plated Alloy Steel',
      description: 'M10 × 115 mm torque-to-yield flanged head bolt clamping the cylinder head and MLS gasket into the block bosses.',
      specs: [
        ['Thread Size', 'M10 × 1.25'],
        ['Length', '115.0 mm'],
        ['Stage Torque', '25 → 45 → +60°'],
        ['Engagement', '39.0 mm in block'],
      ],
    };
  }
  if (name.startsWith('camshaft_')) {
    const side = name.includes('intake') ? 'Intake' : 'Exhaust';
    return {
      title: `DOHC ${side} Camshaft`,
      subsystem: cleanSub,
      material: 'Chilled Ground Billet Steel',
      description: `Hollow rifle-drilled ${side.toLowerCase()} camshaft with 6 egg-shaped lobes phased at 120° cam intervals (240° crank) for the 1-3-2 firing order.`,
      specs: [
        ['Speed Ratio', '0.50× Crankshaft'],
        ['Peak Lift', '8.00 mm'],
        ['Duration', '232° Crank'],
        ['Journal OD', '24.00 mm'],
      ],
    };
  }
  if (name.startsWith('valve_intake_') || name.startsWith('valve_exhaust_')) {
    const isIn = name.includes('intake');
    return {
      title: `${isIn ? 'Intake' : 'Exhaust'} Poppet Valve #${name.split('_').pop()}`,
      subsystem: cleanSub,
      material: isIn ? 'SUH11 Martensitic Steel' : '21-4N Heat-Resistant Steel',
      description: `Canted ${isIn ? '+22°' : '-22°'} pent-roof poppet valve driven directly via cylindrical bucket lifters.`,
      specs: [
        ['Head Diameter', isIn ? '25.5 mm' : '21.5 mm'],
        ['Stem Diameter', '5.50 mm'],
        ['Valve Angle', isIn ? '+22° Intake' : '-22° Exhaust'],
        ['Cold Lash', isIn ? '0.18–0.22 mm' : '0.28–0.32 mm'],
      ],
    };
  }
  if (name.startsWith('valve_spring_') || name.startsWith('lifter_')) {
    const isLifter = name.startsWith('lifter_');
    return {
      title: isLifter ? `Direct-Acting Bucket Lifter #${name.split('_').pop()}` : `Helical Valve Spring #${name.split('_').pop()}`,
      subsystem: cleanSub,
      material: isLifter ? 'Hardened Ground Steel' : 'Cr-Si Tempered Spring Steel',
      description: isLifter
        ? 'K6A shimless/direct-acting cylindrical tappet bucket transmitting cam lobe lift directly to the valve stem tip.'
        : '6.5-turn progressive coil valve spring with machined top retainer preventing valve float up to 7,000+ RPM.',
      specs: isLifter
        ? [['Bucket OD', '28.0 mm'], ['Height', '23.5 mm'], ['Actuation', 'Direct DOHC'], ['Max Lift', '8.00 mm']]
        : [['Coil OD', '20.6 mm'], ['Wire Dia.', '2.60 mm'], ['Active Coils', '6.5 Turns'], ['Redline', '7,000 RPM']],
    };
  }
  if (name.startsWith('spark_plug_')) {
    return {
      title: `Iridium Spark Plug #${name.slice(-1)}`,
      subsystem: cleanSub,
      material: 'Alumina Ceramic + Nickel Steel',
      description: 'Center-mounted M12 × 1.25 long-reach spark plug firing directly at the pent-roof combustion chamber apex.',
      specs: [
        ['Thread', 'M12 × 1.25'],
        ['Hex Size', '16 mm'],
        ['Electrode Gap', '0.8–0.9 mm'],
        ['Torque', '18 Nm'],
      ],
    };
  }
  if (name.startsWith('sprocket_') || name === 'timing_chain' || name.startsWith('timing_')) {
    const map = {
      sprocket_crank: ['Crankshaft Timing Sprocket (18T)', '18 Teeth (1.0×)', '49.28 mm OD'],
      sprocket_cam_intake: ['Intake Cam Sprocket (36T)', '36 Teeth (0.5×)', '94.92 mm OD'],
      sprocket_cam_exhaust: ['Exhaust Cam Sprocket (36T)', '36 Teeth (0.5×)', '94.92 mm OD'],
      timing_chain: ['Roller Timing Chain (118 Links)', '7.89 mm Pitch', '930.6 mm Loop'],
      timing_guide_fixed: ['Fixed Taut-Side Chain Guide', 'PA66 Glass Nylon', 'Exhaust Side'],
      timing_guide_tensioner: ['Pivoting Tensioner Arm', 'PA66 Glass Nylon', 'Intake Slack Side'],
      timing_tensioner_hydraulic: ['Hydraulic Chain Tensioner', 'Oil-Fed Ratchet', 'Head Port X=-136'],
    };
    const info = map[name] || [name, '2:1 DOHC Drive', 'Hardened Steel'];
    return {
      title: info[0],
      subsystem: cleanSub,
      material: name.includes('guide') ? 'Glass-Filled PA66 Nylon' : 'Case-Hardened Steel',
      description: 'Exact 2:1 cam-to-crank roller chain timing drive with hydraulic oil-fed ratcheting chain tensioner.',
      specs: [
        ['Drive Ratio', '2 : 1 (36T / 18T)'],
        ['Spec', info[1]],
        ['Geometry', info[2]],
        ['Plane X', '-152.0 mm'],
      ],
    };
  }
  if (name.startsWith('oil_pump_') || name === 'oil_pickup_strainer' || name === 'k6a_oil_pan' || name === 'oil_drain_plug') {
    return {
      title: name.replace(/^k6a_/, '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      subsystem: cleanSub,
      material: name.includes('rotor') ? 'Sintered Powdered Steel' : 'Stamped Steel / Cast Aluminum',
      description: 'Crank-driven 4/5-lobe trochoid oil pump drawing oil from the bottom-sump mesh strainer basket into the pressurized block gallery.',
      specs: [
        ['Pump Type', '4/5-Lobe Trochoid'],
        ['Sump Capacity', '2.8 Liters'],
        ['Drain Plug', 'M14 (35 Nm)'],
        ['Rotor Ratio', '1.0× / 0.8×'],
      ],
    };
  }
  if (name === 'k6a_timing_cover' || name === 'k6a_valve_cover' || name === 'crank_front_seal' || name === 'oil_filler_cap' || name.startsWith('ignition_coil_')) {
    return {
      title: name.replace(/^k6a_/, '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      subsystem: cleanSub,
      material: name.includes('cover') ? 'ADC12 Cast Aluminum' : 'Glass-Filled Nylon / Viton',
      description: name.startsWith('ignition_coil')
        ? 'Direct coil-on-plug (COP) high-voltage ignition module seated directly over the center spark plug tube.'
        : 'Sealed engine enclosure protecting internal timing drive, camshafts, and pressurized oil galleries.',
      specs: [
        ['Sealing', 'RTV / Molded Viton'],
        ['Fasteners', 'M6 Perimeter (10 Nm)'],
        ['Ignition', '3 × Direct COP'],
        ['System', '12V Sequential'],
      ],
    };
  }
  if (name === 'k6a_intake_manifold' || name === 'throttle_body' || name === 'fuel_rail' || name.startsWith('injector_')) {
    return {
      title: name.replace(/^k6a_/, '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      subsystem: cleanSub,
      material: name === 'fuel_rail' ? 'Anodized Billet Aluminum' : 'Cast Aluminum / Polymer',
      description: 'Multi-point electronic fuel injection (EPI) intake assembly with 3 tuned runners, plenum, 42 mm throttle body, and angled injectors.',
      specs: [
        ['Throttle Bore', 'Ø42.0 mm'],
        ['Fuel Pressure', '3.0 bar (43.5 psi)'],
        ['Injection', '3 × Sequential MPI'],
        ['Plenum Side', 'Intake (+Y CAD)'],
      ],
    };
  }
  if (name === 'k6a_exhaust_manifold') {
    return {
      title: '3-into-1 Exhaust Manifold',
      subsystem: cleanSub,
      material: 'Heat-Tinted Stainless / Cast Iron',
      description: 'Equal-swept 3-into-1 primary runners merging into a 3-bolt collector cone with welded lambda O2 sensor bung.',
      specs: [
        ['Configuration', '3-into-1 Collector'],
        ['Runner OD', '33.0 mm'],
        ['O2 Sensor', 'M18 × 1.5 Heated'],
        ['Flange Torque', '23 Nm (6 × M8)'],
      ],
    };
  }
  if (name.startsWith('pulley_') || name === 'serpentine_belt' || name === 'k6a_water_pump' || name === 'thermostat_housing' || name === 'k6a_alternator') {
    return {
      title: name.replace(/^k6a_/, '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      subsystem: cleanSub,
      material: name === 'serpentine_belt' ? 'EPDM Multi-Rib Rubber' : name.startsWith('pulley') ? 'Hard-Anodized Steel' : 'Die-Cast Aluminum',
      description: 'Front 4PK serpentine accessory drive system powering the centrifugal coolant water pump and compact 12V alternator.',
      specs: [
        ['Belt Spec', '4PK Multi-Ribbed'],
        ['Crank Pulley', 'Ø102 mm (1.00×)'],
        ['Water Pump', 'Ø75 mm (1.36×)'],
        ['Alternator', 'Ø53 mm (1.92×)'],
      ],
    };
  }
  if (name === 'oil_filter') {
    return {
      title: 'Spin-On Oil Filter Canister',
      subsystem: cleanSub,
      material: 'Painted Steel + Pleated Media',
      description: 'Full-flow OEM Suzuki spin-on oil filter threaded directly onto the block intake-side feed/return boss.',
      specs: [
        ['OEM Size', 'Ø65.6 × 76 mm'],
        ['Bypass Valve', '1.0 bar'],
        ['Thread', '3/4"-16 UNF'],
        ['Filtration', '20 µm Full-Flow'],
      ],
    };
  }
  if (name === 'k6a_flywheel' || name.startsWith('bolt_flywheel_') || name === 'k6a_starter_motor') {
    return {
      title: name.replace(/^k6a_/, '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      subsystem: cleanSub,
      material: name === 'k6a_flywheel' ? 'Machined Billet Steel' : '12V Steel / Cast Aluminum',
      description: 'Rear drivetrain interface featuring a 96-tooth starter ring gear, 6-bolt crankshaft flange, and meshing 11-tooth Bendix starter motor.',
      specs: [
        ['Ring Gear', '96 Teeth (Ø214 mm)'],
        ['Starter Pinion', '11 Teeth (8.7:1)'],
        ['Flywheel Bolts', '6 × M10 (70 Nm)'],
        ['Bolt Circle', '54.0 mm BCD'],
      ],
    };
  }

  return {
    title: name.replace(/^k6a_/, '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
    subsystem: cleanSub,
    material: 'Automotive Grade Alloy',
    description: 'Precision factory Suzuki K6A 658cc inline-3 DOHC component modeled at exact 1:1 millimeter scale.',
    specs: [
      ['Engine', 'Suzuki K6A 658cc'],
      ['Bore × Stroke', '68.0 × 60.4 mm'],
      ['Firing Order', '1-3-2 (240°)'],
      ['Scale', '1 mm = 0.001 m'],
    ],
  };
}
