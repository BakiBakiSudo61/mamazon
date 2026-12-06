import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

type Point = [number, number, number];
type Ring = [number, number, number, number];
type Paint = string | ((angle: number, ring: number) => string);
type Sections = 'vertical' | 'forward';

const cast = [
  {
    name: 'Fox',
    fur: '#c46432',
    shadow: '#873c23',
    bib: '#f0c89a',
    shirt: '#253e4c',
    vest: '#a56432',
    trim: '#f2c180',
    width: 0.45,
  },
  {
    name: 'Boar',
    fur: '#946650',
    shadow: '#64463a',
    bib: '#cc9679',
    shirt: '#58604b',
    vest: '#75442e',
    trim: '#ddac66',
    width: 0.55,
  },
  {
    name: 'Bull',
    fur: '#433934',
    shadow: '#29292a',
    bib: '#c4a58c',
    shirt: '#496575',
    vest: '#313d46',
    trim: '#bd925b',
    width: 0.59,
  },
  {
    name: 'Badger',
    fur: '#a9a59a',
    shadow: '#3a3a3c',
    bib: '#eee3cc',
    shirt: '#615856',
    vest: '#794442',
    trim: '#d4ac78',
    width: 0.46,
  },
] as const;

const ink = '#28262b';
const brass = '#d1a454';

function addColors(geometry: T.BufferGeometry, color: string) {
  const value = new T.Color(color);
  const colors = new Float32Array(geometry.getAttribute('position').count * 3);
  for (let i = 0; i < colors.length; i += 3) value.toArray(colors, i);
  geometry.setAttribute('color', new T.BufferAttribute(colors, 3));
}

function sections(mode: Sections, rings: Ring[], paint: Paint, n = 20) {
  const positions: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  rings.forEach(([axis, width, depth, offset], i) => {
    for (let j = 0; j < n; j++) {
      const angle = (j * Math.PI * 2) / n;
      if (mode === 'vertical')
        positions.push(width * Math.sin(angle), axis, offset + depth * Math.cos(angle));
      else positions.push(width * Math.cos(angle), offset + depth * Math.sin(angle), axis);
      new T.Color(typeof paint === 'string' ? paint : paint(angle, i)).toArray(colors, colors.length);
      if (i + 1 < rings.length) {
        const a = i * n + j,
          b = i * n + ((j + 1) % n);
        indices.push(a, b, a + n, b, b + n, a + n);
      }
    }
  });
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

// A joint uses one draw call, including its painted panels, buttons, eyes and fur.
class Joint {
  private parts: T.BufferGeometry[] = [];

  add(geometry: T.BufferGeometry, position: Point = [0, 0, 0], rotation: Point = [0, 0, 0]) {
    geometry.deleteAttribute('uv');
    geometry.rotateX(rotation[0]);
    geometry.rotateY(rotation[1]);
    geometry.rotateZ(rotation[2]);
    geometry.translate(...position);
    this.parts.push(geometry);
  }

  oval(position: Point, radii: Point, color: string, rotation?: Point) {
    const shape = new T.SphereGeometry(1, 14, 9);
    shape.scale(...radii);
    addColors(shape, color);
    this.add(shape, position, rotation);
  }

  // A tapered sweep works for a horn, paw, brow or seam. The radius interpolates along its path.
  sweep(points: Point[], radii: number[], paint: Paint, sides = 9, length = 10) {
    const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
    const shape = new T.TubeGeometry(curve, length, 1, sides, false);
    const pos = shape.getAttribute('position');
    const colorData: number[] = [];
    const vertex = new T.Vector3();
    for (let i = 0; i <= length; i++) {
      const t = i / length;
      const center = curve.getPointAt(t);
      const index = t * (radii.length - 1),
        left = Math.floor(index);
      const radius = T.MathUtils.lerp(radii[left], radii[Math.min(left + 1, radii.length - 1)], index - left);
      for (let j = 0; j <= sides; j++) {
        const k = i * (sides + 1) + j;
        vertex.fromBufferAttribute(pos, k).sub(center).multiplyScalar(radius).add(center);
        pos.setXYZ(k, vertex.x, vertex.y, vertex.z);
        new T.Color(typeof paint === 'string' ? paint : paint(t, i)).toArray(colorData, colorData.length);
      }
    }
    shape.setAttribute('color', new T.Float32BufferAttribute(colorData, 3));
    this.add(shape);
  }

  panel(outline: Point[], peak: Point, color: string) {
    const data = new T.BufferGeometry(),
      indices: number[] = [];
    data.setAttribute('position', new T.Float32BufferAttribute([...outline.flat(), ...peak], 3));
    for (let i = 0; i < outline.length; i++) indices.push(i, (i + 1) % outline.length, outline.length);
    data.setIndex(indices);
    data.computeVertexNormals();
    addColors(data, color);
    this.add(data);
  }

  mesh(material: T.Material, name: string) {
    const geometry = mergeGeometries(this.parts)!;
    this.parts.forEach((g) => g.dispose());
    const mesh = new T.Mesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }
}

function ear(head: Joint, side: number, seat: number) {
  const c = cast[seat];
  if (seat === 3) {
    head.oval([side * 0.31, 0.54, -0.086], [0.148, 0.15, 0.085], c.bib);
    head.oval([side * 0.318, 0.55, -0.023], [0.097, 0.1, 0.044], c.shadow);
    return;
  }
  const tipX = [0.395, 0.54, 0.61][seat],
    tipY = [0.89, 0.64, 0.52][seat];
  const a: Point = [side * 0.15, 0.46, -0.05],
    b: Point = [side * 0.37, 0.37, -0.09];
  const tip: Point = [side * tipX, tipY, -0.14];
  const outer: Point[] = [a, b, tip];
  if (side === -1) outer.reverse();
  head.panel(outer, [side * 0.31, 0.54, 0.004], c.fur);
  const back: Point[] = [...outer].reverse();
  head.panel(back, [side * 0.3, 0.52, -0.19], c.shadow);
  const inner: Point[] = [
    [side * 0.218, 0.48, -0.016],
    [side * 0.34, 0.437, -0.031],
    [side * (tipX - 0.029), tipY - 0.072, -0.103],
  ];
  if (side === -1) inner.reverse();
  head.panel(inner, [side * 0.31, 0.528, 0.018], seat === 0 ? '#78413e' : '#a16d64');
}

function face(seat: number) {
  const c = cast[seat],
    h = new Joint();
  // Sections follow the cranium into the muzzle so the silhouette reads in profile as well as head on.
  const rings: Ring[][] = [
    [
      [-0.33, 0.035, 0.09, 0.31],
      [-0.25, 0.27, 0.27, 0.32],
      [-0.06, 0.354, 0.327, 0.315],
      [0.1, 0.337, 0.301, 0.305],
      [0.235, 0.235, 0.23, 0.282],
      [0.37, 0.155, 0.135, 0.232],
      [0.53, 0.097, 0.081, 0.212],
      [0.56, 0.018, 0.045, 0.215],
    ],
    [
      [-0.35, 0.045, 0.09, 0.32],
      [-0.26, 0.31, 0.29, 0.315],
      [-0.06, 0.412, 0.344, 0.302],
      [0.13, 0.394, 0.297, 0.282],
      [0.26, 0.301, 0.245, 0.25],
      [0.41, 0.215, 0.169, 0.21],
      [0.52, 0.168, 0.135, 0.205],
    ],
    [
      [-0.32, 0.055, 0.11, 0.35],
      [-0.24, 0.32, 0.29, 0.32],
      [-0.04, 0.433, 0.367, 0.314],
      [0.12, 0.397, 0.319, 0.296],
      [0.255, 0.277, 0.23, 0.248],
      [0.4, 0.242, 0.18, 0.198],
      [0.49, 0.16, 0.1, 0.174],
    ],
    [
      [-0.34, 0.035, 0.095, 0.31],
      [-0.23, 0.293, 0.281, 0.315],
      [-0.055, 0.36, 0.304, 0.312],
      [0.12, 0.319, 0.288, 0.292],
      [0.249, 0.234, 0.217, 0.258],
      [0.397, 0.159, 0.13, 0.214],
      [0.5, 0.092, 0.081, 0.203],
    ],
  ];
  h.add(
    sections(
      'forward',
      rings[seat],
      (angle, ring) => {
        const y = Math.sin(angle);
        if (seat === 3) {
          if (ring >= 1 && y > -0.35 && y < 0.91) return c.shadow;
          return y < -0.45 ? '#c5bfb1' : c.bib;
        }
        if (seat === 2 && ring >= 4) return c.bib;
        if (y < -0.32 && ring >= 2) return c.bib;
        if (ring < 2 || y < -0.4) return c.shadow;
        return c.fur;
      },
      24,
    ),
  );

  const eyeX = [0.227, 0.285, 0.285, 0.221][seat],
    eyeZ = [0.207, 0.211, 0.211, 0.2][seat];
  for (const s of [-1, 1]) {
    ear(h, s, seat);
    const y = 0.4,
      rot: Point = [0, s * 0.46, -s * 0.095];
    h.oval([s * eyeX, y, eyeZ], [0.103, 0.071, 0.045], c.shadow, rot);
    h.oval([s * (eyeX + 0.008), y + 0.001, eyeZ + 0.026], [0.085, 0.045, 0.03], '#eee2c5', rot);
    h.oval(
      [s * (eyeX + 0.0), y, eyeZ + 0.056],
      [0.045, 0.04, 0.018],
      seat === 3 ? '#a68d59' : '#bd8852',
      rot,
    );
    h.oval([s * (eyeX + 0.002), y, eyeZ + 0.073], [0.024, 0.033, 0.012], ink, rot);
    h.oval([s * (eyeX + 0.002) - 0.008, y + 0.018, eyeZ + 0.085], [0.009, 0.011, 0.006], '#fff4d9');
    h.sweep(
      [
        [s * (eyeX - 0.081), 0.427, eyeZ + 0.052],
        [s * eyeX, 0.441, eyeZ + 0.058],
        [s * (eyeX + 0.076), 0.431, eyeZ + 0.004],
      ],
      [0.003, 0.012, 0.003],
      c.shadow,
      6,
      7,
    );
    h.sweep(
      [
        [s * (eyeX - 0.084), 0.431, eyeZ + 0.041],
        [s * eyeX, 0.454, eyeZ + 0.035],
        [s * (eyeX + 0.1), 0.467, eyeZ - 0.04],
      ],
      [0.016, 0.035, 0.009],
      seat === 0 ? '#6b3427' : c.shadow,
      7,
      6,
    );
    if (seat === 0) {
      // Three staggered cheek tufts give the fox its swept-back ruff.
      for (let i = 0; i < 3; i++) {
        h.sweep(
          [
            [s * (0.25 - i * 0.025), 0.29 - i * 0.055, 0.14],
            [s * (0.333 - i * 0.018), 0.267 - i * 0.055, 0.1],
            [s * (0.423 - i * 0.03), 0.277 - i * 0.086, 0.006],
          ],
          [0.069, 0.058, 0.003],
          i === 0 ? c.fur : c.bib,
          7,
          5,
        );
      }
    }
    if (seat === 0 || seat === 3) {
      const muzzleZ = seat === 0 ? 0.375 : 0.344;
      h.oval([s * 0.087, 0.194, muzzleZ], [0.095, 0.061, 0.14], c.bib, [0.02, s * -0.13, 0]);
      for (let j = 0; j < 3; j++) {
        h.oval(
          [s * (0.142 + j * 0.009), 0.196 + (j % 2) * 0.021, muzzleZ + 0.067 - j * 0.02],
          [0.007, 0.006, 0.006],
          c.shadow,
        );
      }
      h.sweep(
        [
          [s * 0.132, 0.207, muzzleZ + 0.067],
          [s * 0.211, 0.207, muzzleZ + 0.072],
          [s * 0.252, 0.216, muzzleZ + 0.05],
        ],
        [0.004, 0.003, 0.001],
        c.bib,
        5,
        4,
      );
    }
    if (seat === 1) {
      h.oval([s * 0.199, 0.215, 0.303], [0.115, 0.127, 0.093], c.fur, [0, s * 0.26, s * -0.11]);
      h.sweep(
        [
          [s * 0.185, 0.152, 0.361],
          [s * 0.244, 0.151, 0.41],
          [s * 0.286, 0.216, 0.409],
          [s * 0.296, 0.279, 0.399],
        ],
        [0.05, 0.046, 0.024, 0.003],
        '#e7d0a7',
        10,
        10,
      );
    }
    if (seat === 2) {
      h.sweep(
        [
          [s * 0.297, 0.53, -0.045],
          [s * 0.45, 0.568, -0.044],
          [s * 0.586, 0.645, -0.048],
          [s * 0.666, 0.757, -0.038],
          [s * 0.686, 0.856, -0.017],
        ],
        [0.11, 0.093, 0.062, 0.034, 0.001],
        (t) => (t > 0.72 ? '#70584a' : '#dfcda3'),
        12,
        14,
      );
    }
  }
  if (seat === 1) {
    h.sweep(
      [
        [-0.106, 0.111, 0.453],
        [0, 0.096, 0.476],
        [0.109, 0.122, 0.449],
      ],
      [0.002, 0.011, 0.002],
      c.shadow,
      7,
      8,
    );
    h.oval([0, 0.204, 0.514], [0.176, 0.128, 0.086], '#bd8872');
    for (const s of [-1, 1])
      h.oval([s * 0.072, 0.207, 0.583], [0.026, 0.044, 0.015], '#4b3731', [0, s * 0.12, s * 0.22]);
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * 0.041;
      h.sweep(
        [
          [x, 0.58, -0.03],
          [x * 0.96, 0.653, -0.051],
          [x * 0.9, 0.71 - 0.017 * Math.abs(i - 2), -0.13],
        ],
        [0.05, 0.036, 0.002],
        c.shadow,
        8,
        5,
      );
    }
  } else if (seat === 2) {
    h.oval([0, 0.186, 0.435], [0.243, 0.142, 0.13], '#bb9a82');
    for (const s of [-1, 1])
      h.oval([s * 0.109, 0.214, 0.54], [0.048, 0.03, 0.017], '#584339', [0, s * 0.35, s * 0.2]);
    h.sweep(
      [
        [-0.056, 0.164, 0.538],
        [-0.068, 0.1, 0.55],
        [0, 0.065, 0.565],
        [0.066, 0.1, 0.55],
        [0.056, 0.164, 0.538],
      ],
      [0.012, 0.013, 0.013, 0.013, 0.012],
      brass,
      8,
      12,
    );
    h.oval([-0.068, 0.57, 0.12], [0.142, 0.104, 0.128], '#6c5847', [0.12, -0.35, -0.36]);
    h.oval([0.056, 0.591, 0.053], [0.111, 0.111, 0.14], '#594a40', [0.23, 0.41, 0.27]);
  } else {
    h.oval([0, 0.216, seat === 0 ? 0.529 : 0.492], [0.093, 0.061, 0.051], ink);
    for (const s of [-1, 1])
      h.sweep(
        [
          [0, 0.168, 0.51],
          [s * 0.075, 0.144, 0.459],
          [s * 0.147, 0.145, 0.365],
        ],
        [0.007, 0.009, 0.002],
        c.shadow,
        5,
        6,
      );
    if (seat === 3) {
      // A stitched flat cap with a separate peak sits between the round ears.
      h.oval([0, 0.572, -0.067], [0.277, 0.131, 0.245], '#536354', [0.09, 0, 0.055]);
      h.oval([0.02, 0.559, 0.124], [0.255, 0.03, 0.161], '#353c36', [0.13, 0, 0.035]);
      h.oval([0.006, 0.699, -0.072], [0.028, 0.013, 0.028], brass);
    }
  }
  return h;
}

function outfit(seat: number) {
  const c = cast[seat],
    b = new Joint(),
    w = c.width;
  b.add(
    sections(
      'vertical',
      [
        [-0.61, w * 0.66, 0.23, -0.07],
        [-0.4, w * 0.77, 0.27, -0.07],
        [0.01, w * 0.9, 0.3, -0.065],
        [0.38, w, 0.29, -0.065],
        [0.55, w * 0.95, 0.257, -0.065],
        [0.65, w * 0.75, 0.207, -0.055],
        [0.72, 0.159, 0.143, -0.045],
      ],
      (theta, level) => {
        if (level === 0) return '#342c29';
        if (seat === 1) return c.shirt;
        const x = Math.abs(Math.sin(theta));
        const gap = [0.04, 0.05, 0.1, 0.22, 0.42, 0.67, 1][level];
        return Math.cos(theta) > 0 && x < gap ? c.shirt : c.vest;
      },
    ),
  );
  b.oval([0, 0.764, -0.04], [0.165, 0.193, 0.16], c.fur);
  b.add(
    sections(
      'vertical',
      [
        [0.65, 0.17, 0.158, -0.034],
        [0.68, 0.184, 0.166, -0.035],
        [0.766, 0.166, 0.15, -0.035],
      ],
      c.shirt,
    ),
  );
  if (seat === 1) {
    b.panel(
      [
        [-0.22, -0.27, 0.244],
        [0.22, -0.27, 0.244],
        [0.205, 0.315, 0.229],
        [-0.203, 0.315, 0.231],
      ],
      [0, 0.021, 0.265],
      c.vest,
    );
    b.panel(
      [
        [-0.092, 0.149, 0.268],
        [0.103, 0.149, 0.267],
        [0.098, 0.047, 0.278],
        [0.021, 0.013, 0.279],
        [-0.081, 0.043, 0.277],
      ],
      [0.009, 0.083, 0.29],
      '#855338',
    );
  }
  // Folded collars project beyond the breast so they catch sidelight.
  for (const s of [-1, 1]) {
    const collar: Point[] = [
      [s * 0.04, 0.676, 0.121],
      [s * 0.19, 0.686, 0.072],
      [s * 0.243, 0.589, 0.124],
      [s * 0.136, 0.526, 0.201],
    ];
    if (s < 0) collar.reverse();
    b.panel(collar, [s * 0.144, 0.602, 0.198], seat === 3 ? '#b59a7a' : c.shirt);
    if (seat === 1) {
      b.sweep(
        [
          [s * 0.262, 0.652, 0.087],
          [s * 0.243, 0.502, 0.169],
          [s * 0.218, 0.287, 0.204],
          [s * 0.209, -0.18, 0.22],
        ],
        [0.043, 0.045, 0.043, 0.041],
        c.vest,
        6,
        10,
      );
      b.oval([s * 0.221, 0.342, 0.239], [0.042, 0.034, 0.011], brass);
    } else {
      b.sweep(
        [
          [s * 0.247, 0.613, 0.121],
          [s * 0.208, 0.486, 0.177],
          [s * 0.107, 0.259, 0.218],
          [s * 0.031, 0.047, 0.236],
        ],
        [0.008, 0.009, 0.009, 0.007],
        c.trim,
        5,
        9,
      );
    }
  }
  if (seat === 0) {
    b.sweep(
      [
        [-0.15, 0.7, 0.09],
        [0, 0.642, 0.154],
        [0.15, 0.696, 0.101],
      ],
      [0.035, 0.049, 0.036],
      '#81483a',
      8,
      8,
    );
    b.sweep(
      [
        [0, 0.643, 0.156],
        [0.013, 0.574, 0.17],
        [0.051, 0.491, 0.182],
      ],
      [0.055, 0.052, 0.022],
      '#a35d46',
      7,
      8,
    );
    b.sweep(
      [
        [0.29, 0.319, 0.168],
        [0.281, 0.228, 0.19],
        [0.203, 0.185, 0.219],
        [0.147, 0.227, 0.224],
      ],
      [0.009, 0.008, 0.007, 0.009],
      brass,
      6,
      12,
    );
  } else if (seat === 2) {
    b.oval([-0.277, 0.385, 0.173], [0.077, 0.043, 0.008], '#a8764d', [0, -0.32, -0.08]);
  } else if (seat === 3) {
    b.sweep(
      [
        [-0.152, 0.644, 0.109],
        [0, 0.598, 0.194],
        [0.17, 0.66, 0.116],
      ],
      [0.048, 0.053, 0.045],
      '#a45043',
      8,
      9,
    );
    b.sweep(
      [
        [0.101, 0.61, 0.158],
        [0.171, 0.545, 0.179],
        [0.19, 0.493, 0.168],
      ],
      [0.047, 0.036, 0.005],
      '#b96350',
      7,
      6,
    );
  }
  for (let j = 0; j < (seat === 1 ? 0 : 3); j++)
    b.oval([0.017, 0.31 - j * 0.131, 0.234], [0.016, 0.016, 0.009], brass);
  return b;
}

function arm(seat: number, side: number) {
  const c = cast[seat],
    a = new Joint();
  a.sweep(
    [
      [0, 0, 0],
      [side * 0.066, -0.078, 0.055],
      [side * 0.103, -0.258, 0.159],
      [side * 0.088, -0.34, 0.264],
    ],
    [0.135, 0.155, 0.139, 0.125],
    c.shirt,
    11,
    10,
  );
  a.sweep(
    [
      [side * 0.089, -0.325, 0.226],
      [side * 0.071, -0.358, 0.325],
      [side * 0.012, -0.38, 0.466],
      [side * -0.041, -0.392, 0.58],
    ],
    [0.136, 0.128, 0.111, 0.092],
    c.shirt,
    11,
    9,
  );
  if (seat === 2 || seat === 1) {
    for (let j = 0; j < 2; j++) {
      a.oval(
        [side * (0.071 - 0.014 * j), -0.354 - 0.005 * j, 0.334 + 0.026 * j],
        [0.135, 0.124, 0.032],
        j ? '#627787' : c.shirt,
        [0.24, side * -0.29, 0],
      );
    }
  }
  a.oval([side * -0.037, -0.385, 0.568], [0.113, 0.095, 0.049], c.trim, [0.07, side * -0.27, 0]);
  a.oval([side * -0.071, -0.409, 0.657], [0.107, 0.083, 0.13], c.fur, [0.15, side * -0.22, 0]);
  const fingers = seat === 1 || seat === 2 ? 2 : 3;
  for (let j = 0; j < fingers; j++) {
    const spread = (j - (fingers - 1) / 2) * 0.049;
    a.oval(
      [side * (-0.078 + spread), -0.428, 0.742 - Math.abs(spread) * 0.26],
      [fingers === 2 ? 0.047 : 0.036, 0.045, 0.065],
      seat === 0 || seat === 2 ? c.shadow : c.fur,
      [0.15, side * -0.22, 0],
    );
  }
  a.oval([side * -0.155, -0.401, 0.674], [0.042, 0.048, 0.075], c.fur, [0.1, side * -0.37, 0]);
  return a;
}

/** その席がいま見せる動き。イベントの直後だけ使い、終わると active / idle に戻る */
export type AnimalCue =
  | 'idle'
  | 'bid'
  | 'doubt'
  | 'doubted'
  | 'aim'
  | 'shot'
  | 'spared'
  | 'item'
  | 'open'
  | 'win'
  | 'lose'
  /** ライアーズダイスで脱落し、銃口を自分に向けている */
  | 'selfaim';

export interface AnimalPose {
  time: number;
  /** イベント発生からの秒数 */
  elapsed: number;
  active: boolean;
  cue: AnimalCue;
  /** ケース開封の結果。open のときだけ使う */
  rarity?: 'common' | 'rare' | 'epic' | 'legendary';
  out: boolean;
  reduced: boolean;
}

const smooth = (t: number, a: number, b: number) => T.MathUtils.smoothstep(t, a, b);
/** a で立ち上がり b から c にかけて戻る山形 */
const bump = (t: number, a: number, b: number, c: number) => smooth(t, 0, a) * (1 - smooth(t, b, c));

export function createAnimal(seat: number) {
  const c = cast[seat],
    root = new T.Group(),
    torso = new T.Group();
  root.name = c.name;
  torso.name = c.name + ' seated rig';
  root.add(torso);
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.78,
    metalness: 0.04,
    side: T.DoubleSide,
  });
  torso.add(outfit(seat).mesh(material, c.name + ' coat'));
  const head = face(seat).mesh(material, c.name + ' head');
  head.position.set(0, 0.84, -0.02);
  torso.add(head);
  const arms = [-1, 1].map((s) => {
    const limb = arm(seat, s).mesh(material, c.name + (s < 0 ? ' right foreleg' : ' left foreleg'));
    limb.position.set(s * c.width * 0.82, 0.48, -0.035);
    torso.add(limb);
    return limb;
  });
  const sides = [-1, 1];
  // 利き手。席ごとに変えて、全員が同じ動きに見えないようにする
  const main = seat % 2;
  let last = -1;
  return {
    root,
    pose({ time, elapsed: e, active, cue, rarity, out, reduced }: AnimalPose) {
      const phase = seat * 1.91;
      const live = !reduced && !out;
      const idle = live ? Math.sin(time * 1.17 + phase) : 0;
      const breathe = live ? Math.sin(time * 2.1 + phase) : 0;
      // 目標の姿勢。最後に前フレームから滑らかに寄せる
      let lean = 0,
        lift = idle * 0.01 + breathe * 0.006,
        headX = 0.012,
        headY = Math.sin(phase) * 0.09 + idle * 0.04,
        headZ = Math.sin(phase) * 0.035;
      const armX = [-idle * 0.008, idle * 0.008],
        armZ = [0, 0];
      const ev = reduced ? 0.9 : e;
      // 見回し。数秒おきに少しだけ横を見る
      if (live && !active) headY += Math.sin(time * 0.37 + phase * 2) ** 9 * 0.32;
      if (out) {
        lean = -0.13;
        lift = -0.12;
        headX = 0.3;
        armX[0] = armX[1] = 0.15;
      } else if (cue === 'win') {
        const wave = live ? Math.sin(time * 5.2 + phase) : 0;
        lift = 0.04 + Math.abs(Math.sin(time * 5.2)) * (live ? 0.05 : 0);
        headX = -0.2;
        headY = live ? Math.sin(time * 2.6) * 0.15 : 0;
        armX[0] = -2.3 - wave * 0.25;
        armX[1] = -2.3 + wave * 0.25;
        armZ[0] = -0.32;
        armZ[1] = 0.32;
      } else if (cue === 'lose') {
        lean = 0.16;
        lift = -0.04;
        headX = 0.36;
        headY = 0;
        armX[0] = armX[1] = 0.08;
      } else if (cue === 'bid' && ev < 1.4) {
        // 手を上げてから卓をたたき、うなずく
        const up = smooth(ev, 0, 0.3) * (1 - smooth(ev, 0.32, 0.42));
        const slam = smooth(ev, 0.34, 0.42) * (1 - smooth(ev, 0.8, 1.3));
        armX[main] = -1.05 * up + 0.12 * slam;
        lean = 0.1 * slam;
        headX = 0.012 + 0.2 * slam * Math.abs(Math.sin(ev * 9));
        lift = -0.02 * slam;
      } else if (cue === 'doubt' && ev < 2.1) {
        // 宣言した席を指さす
        const point = bump(ev, 0.22, 1.6, 2.1);
        armX[main] = -0.72 * point;
        armZ[main] = -sides[main] * 0.3 * point;
        lean = 0.14 * point;
        headX = -0.08 * point;
        headY = 0;
      } else if (cue === 'doubted' && ev < 2.2) {
        // のけぞってから首を振る
        const jolt = bump(ev, 0.12, 0.5, 1.1);
        const shake = live ? Math.sin(ev * 15) * Math.exp(-ev * 1.6) : 0;
        lean = -0.16 * jolt;
        lift = 0.035 * jolt;
        armX[0] = armX[1] = -0.5 * jolt;
        armZ[0] = 0.16 * jolt;
        armZ[1] = -0.16 * jolt;
        headY = shake * 0.32;
        headX = -0.2 * jolt + 0.15 * smooth(ev, 1.1, 2);
      } else if (cue === 'aim' && ev < 1.6) {
        // 銃を構え、反動で体が跳ねる
        const hold = bump(ev, 0.1, 0.8, 1.5);
        const kick = ev > 0.12 ? Math.exp(-(ev - 0.12) * 6) : 0;
        armX[0] = armX[1] = -0.62 * hold - 0.3 * kick;
        armZ[0] = 0.1 * hold;
        armZ[1] = -0.1 * hold;
        lean = 0.08 * hold - 0.2 * kick;
        headX = -0.06 * hold;
        headY = 0;
      } else if (cue === 'selfaim') {
        // 両手で銃を持ち上げ、うつむいて銃口をのぞき込む。手が震える
        const grip = smooth(ev, 1, 1.5);
        const tremble = live ? Math.sin(time * 34) * 0.03 * grip : 0;
        armX[0] = armX[1] = -1.15 * grip + tremble;
        armZ[0] = 0.28 * grip;
        armZ[1] = -0.28 * grip;
        lean = 0.06 * grip;
        headX = 0.22 * grip + tremble;
        headY = tremble;
      } else if (cue === 'shot') {
        armX[0] = armX[1] = -1.4 * bump(ev, 0.15, 0.6, 1.1);
        headX = -0.3 * bump(ev, 0.1, 0.5, 1);
      } else if (cue === 'spared' && ev < 2.4) {
        // 身をすくめ、空弾とわかって胸をなで下ろす
        const flinch = bump(ev, 0.08, 0.35, 0.6);
        const relief = bump(ev, 0.7, 1.7, 2.4);
        lift = 0.05 * flinch - 0.05 * relief;
        lean = 0.12 * flinch - 0.1 * relief;
        headX = 0.3 * flinch - 0.3 * relief;
        armX[0] = armX[1] = -0.35 * flinch + 0.1 * relief;
        armZ[0] = 0.12 * flinch;
        armZ[1] = -0.12 * flinch;
      } else if (cue === 'item' && ev < 2.4) {
        // 卓の中央へ手を伸ばし、道具を掲げる
        const reach = bump(ev, 0.3, 0.9, 1.3);
        const raise = bump(ev - 0.9, 0.25, 0.9, 1.4);
        armX[main] = -0.42 * reach - 1.25 * raise;
        armZ[main] = -sides[main] * 0.28 * reach;
        lean = 0.17 * reach;
        headX = 0.18 * reach - 0.12 * raise;
        headY = 0;
      } else if (cue === 'open' && ev < 3.2) {
        // 身を乗り出して中身をのぞき、結果に反応する
        const peek = bump(ev, 0.25, 0.8, 1);
        lean = 0.15 * peek;
        headX = 0.24 * peek;
        headY = 0;
        const react = bump(ev - 0.9, 0.2, 1.7, 2.3);
        const bounce = live ? Math.abs(Math.sin(ev * 8)) : 0.5;
        if (rarity === 'legendary' || rarity === 'epic') {
          armX[0] = armX[1] = -2.2 * react;
          armZ[0] = -0.3 * react;
          armZ[1] = 0.3 * react;
          lift += 0.06 * react * bounce;
          headX -= 0.25 * react;
        } else if (rarity === 'rare') {
          armX[main] = -1.6 * react;
          armZ[main] = sides[main] * 0.1 * react;
          lift += 0.03 * react * bounce;
          headX -= 0.12 * react;
        } else {
          lean += 0.1 * react;
          headX += 0.2 * react;
          headY = live ? Math.sin(ev * 6) * 0.14 * react : 0;
        }
      } else if (active) {
        // 考え中。あごに手を当てて小さく揺れる
        const tap = live ? Math.sin(time * 5.5) * 0.04 : 0;
        armX[main] = -0.95 + tap;
        armZ[main] = -sides[main] * 0.42;
        lean = 0.06;
        headX = 0.06;
        headZ = sides[main] * 0.12 + (live ? Math.sin(time * 1.4) * 0.04 : 0);
        headY = live ? Math.sin(time * 0.9 + phase) * 0.1 : 0;
      }
      const k = reduced || last < 0 ? 1 : 1 - Math.exp(-Math.min(0.1, time - last) * 14);
      last = time;
      const ease = (from: number, to: number) => from + (to - from) * k;
      torso.rotation.x = ease(torso.rotation.x, lean);
      torso.position.y = ease(torso.position.y, lift);
      head.rotation.x = ease(head.rotation.x, headX);
      head.rotation.y = ease(head.rotation.y, headY);
      head.rotation.z = ease(head.rotation.z, headZ);
      arms.forEach((limb, i) => {
        limb.rotation.x = ease(limb.rotation.x, armX[i]);
        limb.rotation.z = ease(limb.rotation.z, armZ[i]);
      });
    },
  };
}
