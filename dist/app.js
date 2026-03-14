console.log('Starting app...');
console.log('THREE loaded:', typeof THREE !== 'undefined');
console.log('React loaded:', typeof React !== 'undefined');
console.log('ReactDOM loaded:', typeof ReactDOM !== 'undefined');

const { useState, useRef, useEffect, createElement: h } = React;

function HeightmapToSTL() {
  const [image, setImage] = useState(null);
  const [imageData, setImageData] = useState(null);
  const [processing, setProcessing] = useState(false);
  const [sceneReady, setSceneReady] = useState(false);
  const [debugInfo, setDebugInfo] = useState('No image loaded');

  // Advanced parameters
  const [heightScale, setHeightScale] = useState(10);
  const [baseThickness, setBaseThickness] = useState(2);
  const [resolution, setResolution] = useState(100);
  const [invertHeight, setInvertHeight] = useState(false);
  const [physicalWidth, setPhysicalWidth] = useState(100);
  const [physicalDepth, setPhysicalDepth] = useState(100);
  const [renderMode, setRenderMode] = useState('columns');
  const [colorMode, setColorMode] = useState('greyscale');

  const canvasRef = useRef(null);
  const containerRef = useRef(null);
  const sceneRef = useRef(null);
  const rendererRef = useRef(null);
  const cameraRef = useRef(null);
  const meshRef = useRef(null);
  const controlsRef = useRef(null);

  // Handle image upload
  const handleImageUpload = (e) => {
    console.log('File selected');
    const file = e.target.files[0];
    if (!file) return;

    setDebugInfo('Loading image...');
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        console.log('Image loaded:', img.width, 'x', img.height);
        setImage(img);
        setDebugInfo('Processing image...');
        processImage(img);
      };
      img.onerror = () => {
        console.error('Image load error');
        setDebugInfo('Error loading image');
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  };

  // Process image to extract brightness data
  const processImage = (img) => {
    try {
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');

      // Set canvas size to match resolution
      canvas.width = resolution;
      canvas.height = Math.floor((img.height / img.width) * resolution);

      console.log('Canvas size:', canvas.width, 'x', canvas.height);

      // Draw image scaled to canvas
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      // Get pixel data
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      console.log('Image data extracted:', imgData.data.length, 'bytes');

      setImageData(imgData);
      setDebugInfo(`Ready: ${canvas.width}x${canvas.height} mesh`);
    } catch (error) {
      console.error('Process image error:', error);
      setDebugInfo('Error processing image');
    }
  };

  // Generate heightmap mesh
  const generateHeightmapMesh = () => {
    if (!imageData) {
      console.log('No image data');
      return null;
    }

    console.log('Generating mesh...');
    const width = imageData.width;
    const height = imageData.height;
    const data = imageData.data;

    // Create geometry
    const geometry = new THREE.BufferGeometry();
    const vertices = [];
    const colors = [];
    const indices = [];

    // Scale factors
    const scaleX = physicalWidth / width;
    const scaleZ = physicalDepth / height;

    // Generate top surface vertices
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;

        // Calculate brightness (0-255)
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const brightness = (r + g + b) / 3;

        // Convert to height (0-1)
        let heightValue = brightness / 255;
        if (invertHeight) heightValue = 1 - heightValue;

        // Scale height
        const z = heightValue * heightScale;

        // Add vertex (centered around origin)
        vertices.push(
          (x - width / 2) * scaleX,
          z,
          (y - height / 2) * scaleZ
        );
        if (colorMode === 'color') {
          colors.push(r / 255, g / 255, b / 255);
        } else {
          colors.push(heightValue, heightValue, heightValue);
        }
      }
    }

    // Generate base vertices (bottom of the model)
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        vertices.push(
          (x - width / 2) * scaleX,
          -baseThickness,
          (y - height / 2) * scaleZ
        );
        colors.push(0.15, 0.15, 0.15);
      }
    }

    // Generate top surface indices
    for (let y = 0; y < height - 1; y++) {
      for (let x = 0; x < width - 1; x++) {
        const topLeft = y * width + x;
        const topRight = topLeft + 1;
        const bottomLeft = (y + 1) * width + x;
        const bottomRight = bottomLeft + 1;

        indices.push(topLeft, bottomLeft, topRight);
        indices.push(topRight, bottomLeft, bottomRight);
      }
    }

    // Generate bottom surface indices
    const offset = width * height;
    for (let y = 0; y < height - 1; y++) {
      for (let x = 0; x < width - 1; x++) {
        const topLeft = offset + y * width + x;
        const topRight = topLeft + 1;
        const bottomLeft = offset + (y + 1) * width + x;
        const bottomRight = bottomLeft + 1;

        indices.push(topLeft, topRight, bottomLeft);
        indices.push(topRight, bottomRight, bottomLeft);
      }
    }

    // Generate side walls
    for (let y = 0; y < height - 1; y++) {
      const top1 = y * width;
      const top2 = (y + 1) * width;
      const bottom1 = offset + y * width;
      const bottom2 = offset + (y + 1) * width;
      indices.push(top1, bottom1, top2);
      indices.push(top2, bottom1, bottom2);
    }

    for (let y = 0; y < height - 1; y++) {
      const top1 = y * width + width - 1;
      const top2 = (y + 1) * width + width - 1;
      const bottom1 = offset + y * width + width - 1;
      const bottom2 = offset + (y + 1) * width + width - 1;
      indices.push(top1, top2, bottom1);
      indices.push(top2, bottom2, bottom1);
    }

    for (let x = 0; x < width - 1; x++) {
      const top1 = x;
      const top2 = x + 1;
      const bottom1 = offset + x;
      const bottom2 = offset + x + 1;
      indices.push(top1, top2, bottom1);
      indices.push(top2, bottom2, bottom1);
    }

    for (let x = 0; x < width - 1; x++) {
      const top1 = (height - 1) * width + x;
      const top2 = (height - 1) * width + x + 1;
      const bottom1 = offset + (height - 1) * width + x;
      const bottom2 = offset + (height - 1) * width + x + 1;
      indices.push(top1, bottom1, top2);
      indices.push(top2, bottom1, bottom2);
    }

    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();

    console.log('Mesh generated:', vertices.length / 3, 'vertices,', indices.length / 3, 'triangles');
    return geometry;
  };

  // Generate column-based mesh (each pixel = one 3D column)
  const generateColumnMesh = () => {
    if (!imageData) return null;

    console.log('Generating column mesh...');
    const width = imageData.width;
    const height = imageData.height;
    const data = imageData.data;

    const colW = physicalWidth / width;
    const colD = physicalDepth / height;

    const vertices = [];
    const colors = [];
    const indices = [];
    let vi = 0;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        const brightness = (data[i] + data[i + 1] + data[i + 2]) / 3;
        let hv = brightness / 255;
        if (invertHeight) hv = 1 - hv;

        const colH = hv * heightScale + baseThickness;

        // Color per face
        const r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255;
        let topR, topG, topB, sideR, sideG, sideB;
        if (colorMode === 'color') {
          topR = r; topG = g; topB = b;
          sideR = r * 0.6; sideG = g * 0.6; sideB = b * 0.6;
        } else {
          topR = topG = topB = hv;
          sideR = sideG = sideB = hv * 0.7;
        }
        const botR = 0.15, botG = 0.15, botB = 0.15;

        const x0 = (x - width / 2) * colW;
        const x1 = x0 + colW;
        const z0 = (y - height / 2) * colD;
        const z1 = z0 + colD;
        const yTop = colH;
        const yBot = 0;

        // For flat shading we need separate vertices per face (24 verts per column)
        // Top face
        vertices.push(x0,yTop,z0, x1,yTop,z0, x1,yTop,z1, x0,yTop,z1);
        for (let v = 0; v < 4; v++) colors.push(topR, topG, topB);
        indices.push(vi,vi+1,vi+2, vi,vi+2,vi+3);
        vi += 4;

        // Bottom face
        vertices.push(x0,yBot,z0, x1,yBot,z0, x1,yBot,z1, x0,yBot,z1);
        for (let v = 0; v < 4; v++) colors.push(botR, botG, botB);
        indices.push(vi,vi+2,vi+1, vi,vi+3,vi+2);
        vi += 4;

        // Front face (z0 side)
        vertices.push(x0,yBot,z0, x1,yBot,z0, x1,yTop,z0, x0,yTop,z0);
        for (let v = 0; v < 4; v++) colors.push(sideR, sideG, sideB);
        indices.push(vi,vi+1,vi+2, vi,vi+2,vi+3);
        vi += 4;

        // Back face (z1 side)
        vertices.push(x0,yBot,z1, x1,yBot,z1, x1,yTop,z1, x0,yTop,z1);
        for (let v = 0; v < 4; v++) colors.push(sideR, sideG, sideB);
        indices.push(vi,vi+2,vi+1, vi,vi+3,vi+2);
        vi += 4;

        // Left face (x0 side)
        vertices.push(x0,yBot,z0, x0,yBot,z1, x0,yTop,z1, x0,yTop,z0);
        for (let v = 0; v < 4; v++) colors.push(sideR, sideG, sideB);
        indices.push(vi,vi+2,vi+1, vi,vi+3,vi+2);
        vi += 4;

        // Right face (x1 side)
        vertices.push(x1,yBot,z0, x1,yBot,z1, x1,yTop,z1, x1,yTop,z0);
        for (let v = 0; v < 4; v++) colors.push(sideR, sideG, sideB);
        indices.push(vi,vi+1,vi+2, vi,vi+2,vi+3);
        vi += 4;
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();

    console.log('Column mesh:', vi, 'vertices,', indices.length / 3, 'triangles');
    return geometry;
  };

  // Initialize Three.js scene
  useEffect(() => {
    console.log('Initializing Three.js scene...');
    if (!containerRef.current) {
      console.log('No container ref');
      return;
    }

    try {
      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x1a1a1a);
      sceneRef.current = scene;

      const containerWidth = containerRef.current.clientWidth;
      const containerHeight = 600;

      console.log('Container size:', containerWidth, 'x', containerHeight);

      const camera = new THREE.PerspectiveCamera(45, containerWidth / containerHeight, 0.1, 1000);
      camera.position.set(80, 60, 80);
      camera.lookAt(0, 0, 0);
      cameraRef.current = camera;

      const renderer = new THREE.WebGLRenderer({ antialias: true });
      renderer.setSize(containerWidth, containerHeight);
      renderer.setPixelRatio(window.devicePixelRatio);

      while (containerRef.current.firstChild) {
        containerRef.current.removeChild(containerRef.current.firstChild);
      }
      containerRef.current.appendChild(renderer.domElement);
      rendererRef.current = renderer;

      const ambientLight = new THREE.AmbientLight(0x606060, 1.5);
      scene.add(ambientLight);

      const directionalLight1 = new THREE.DirectionalLight(0xffffff, 1);
      directionalLight1.position.set(50, 50, 50);
      scene.add(directionalLight1);

      const directionalLight2 = new THREE.DirectionalLight(0xffffff, 0.5);
      directionalLight2.position.set(-50, 20, -50);
      scene.add(directionalLight2);

      const gridHelper = new THREE.GridHelper(200, 20, 0x555555, 0x333333);
      scene.add(gridHelper);

      // Orbit controls for mouse navigation
      const controls = new THREE.OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.1;
      controls.rotateSpeed = 0.8;
      controls.zoomSpeed = 1.2;
      controls.panSpeed = 0.8;
      controls.minDistance = 10;
      controls.maxDistance = 400;
      controlsRef.current = controls;

      console.log('Scene initialized successfully');
      setSceneReady(true);

      let animationId;
      const animate = () => {
        animationId = requestAnimationFrame(animate);
        controls.update();
        renderer.render(scene, camera);
      };
      animate();

      const handleResize = () => {
        if (!containerRef.current) return;
        const width = containerRef.current.clientWidth;
        const height = 600;
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        renderer.setSize(width, height);
      };
      window.addEventListener('resize', handleResize);

      return () => {
        console.log('Cleaning up Three.js');
        window.removeEventListener('resize', handleResize);
        cancelAnimationFrame(animationId);
        controls.dispose();
        if (containerRef.current && renderer.domElement) {
          containerRef.current.removeChild(renderer.domElement);
        }
        renderer.dispose();
        setSceneReady(false);
      };
    } catch (error) {
      console.error('Three.js initialization error:', error);
      setDebugInfo('3D initialization error: ' + error.message);
    }
  }, []);

  // Update mesh when parameters change
  useEffect(() => {
    if (!imageData || !sceneRef.current) {
      console.log('Not ready to generate mesh');
      return;
    }

    console.log('Updating mesh...');

    if (meshRef.current) {
      sceneRef.current.remove(meshRef.current);
      meshRef.current.geometry.dispose();
      meshRef.current.material.dispose();
    }

    const geometry = renderMode === 'columns' ? generateColumnMesh() : generateHeightmapMesh();
    if (!geometry) {
      console.log('Failed to generate geometry');
      return;
    }

    const material = new THREE.MeshPhongMaterial({
      vertexColors: true,
      flatShading: renderMode === 'columns',
      side: THREE.DoubleSide
    });

    // Center geometry at origin so orbit pivot = model center
    geometry.center();

    const mesh = new THREE.Mesh(geometry, material);
    meshRef.current = mesh;
    sceneRef.current.add(mesh);

    if (controlsRef.current) {
      controlsRef.current.target.set(0, 0, 0);
      controlsRef.current.update();
    }
    console.log('Mesh added to scene');
  }, [imageData, heightScale, baseThickness, resolution, invertHeight, physicalWidth, physicalDepth, renderMode, colorMode]);

  // Re-process image when resolution changes
  useEffect(() => {
    if (image) {
      console.log('Resolution changed, reprocessing...');
      processImage(image);
    }
  }, [resolution]);

  // Generate STL file
  const generateSTL = () => {
    if (!meshRef.current) {
      console.error('No mesh to export');
      alert('Please upload an image first!');
      return;
    }

    console.log('Generating STL...');
    setProcessing(true);
    setDebugInfo('Generating STL file...');

    setTimeout(() => {
      try {
        const geometry = meshRef.current.geometry;
        const stl = geometryToSTL(geometry);
        downloadSTL(stl, 'relief.stl');
        setProcessing(false);
        setDebugInfo('STL downloaded successfully!');
      } catch (error) {
        console.error('STL generation error:', error);
        setDebugInfo('Error: ' + error.message);
        setProcessing(false);
        alert('Error generating STL: ' + error.message);
      }
    }, 100);
  };

  // Convert geometry to binary STL
  const geometryToSTL = (geometry) => {
    console.log('Converting to STL...');
    const position = geometry.attributes.position;
    const index = geometry.index;
    const triangles = index ? index.count / 3 : position.count / 3;

    console.log('Triangle count:', triangles);

    const bufferSize = 80 + 4 + triangles * 50;
    const buffer = new ArrayBuffer(bufferSize);
    const view = new DataView(buffer);

    const header = 'Generated by Relief';
    for (let i = 0; i < Math.min(header.length, 80); i++) {
      view.setUint8(i, header.charCodeAt(i));
    }

    view.setUint32(80, triangles, true);

    let offset = 84;

    for (let i = 0; i < triangles; i++) {
      const i0 = index ? index.getX(i * 3) : i * 3;
      const i1 = index ? index.getX(i * 3 + 1) : i * 3 + 1;
      const i2 = index ? index.getX(i * 3 + 2) : i * 3 + 2;

      const v0 = new THREE.Vector3(
        position.getX(i0),
        position.getY(i0),
        position.getZ(i0)
      );
      const v1 = new THREE.Vector3(
        position.getX(i1),
        position.getY(i1),
        position.getZ(i1)
      );
      const v2 = new THREE.Vector3(
        position.getX(i2),
        position.getY(i2),
        position.getZ(i2)
      );

      const normal = new THREE.Vector3();
      const edge1 = new THREE.Vector3().subVectors(v1, v0);
      const edge2 = new THREE.Vector3().subVectors(v2, v0);
      normal.crossVectors(edge1, edge2).normalize();

      view.setFloat32(offset, normal.x, true);
      view.setFloat32(offset + 4, normal.y, true);
      view.setFloat32(offset + 8, normal.z, true);
      offset += 12;

      view.setFloat32(offset, v0.x, true);
      view.setFloat32(offset + 4, v0.y, true);
      view.setFloat32(offset + 8, v0.z, true);
      offset += 12;

      view.setFloat32(offset, v1.x, true);
      view.setFloat32(offset + 4, v1.y, true);
      view.setFloat32(offset + 8, v1.z, true);
      offset += 12;

      view.setFloat32(offset, v2.x, true);
      view.setFloat32(offset + 4, v2.y, true);
      view.setFloat32(offset + 8, v2.z, true);
      offset += 12;

      view.setUint16(offset, 0, true);
      offset += 2;
    }

    console.log('STL buffer created:', bufferSize, 'bytes');
    return buffer;
  };

  // Download STL file
  const downloadSTL = (buffer, filename) => {
    console.log('Downloading STL...');
    const blob = new Blob([buffer], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    console.log('Download complete');
  };

  return h('div', { className: 'min-h-screen bg-gray-900 text-white p-8' },
    h('div', { className: 'max-w-7xl mx-auto' },
      h('h1', { className: 'text-4xl font-bold mb-2' }, 'Image to 3D Heightmap STL'),
      h('p', { className: 'text-gray-400 mb-4' }, 'Convert any image to a 3D printable heightmap based on brightness'),
      h('p', { className: 'text-sm text-yellow-400 mb-8' }, 'Debug: ' + debugInfo),

      h('div', { className: 'grid grid-cols-1 lg:grid-cols-3 gap-8' },
        // Controls Panel
        h('div', { className: 'lg:col-span-1 space-y-6' },
          // Upload
          h('div', { className: 'bg-gray-800 rounded-lg p-6' },
            h('h2', { className: 'text-xl font-semibold mb-4' }, '1. Upload Image'),
            h('input', {
              type: 'file',
              accept: 'image/*',
              onChange: handleImageUpload,
              className: 'w-full text-sm text-gray-400 file:mr-4 file:py-2 file:px-4 file:rounded file:border-0 file:bg-blue-600 file:text-white hover:file:bg-blue-700 cursor-pointer'
            }),
            image && h('div', { className: 'mt-4' },
              h('img', { src: image.src, alt: 'Uploaded', className: 'w-full rounded border border-gray-700' })
            )
          ),

          // Controls
          h('div', { className: 'bg-gray-800 rounded-lg p-6' },
            h('h2', { className: 'text-xl font-semibold mb-4' }, '2. Adjust Parameters'),
            h('div', { className: 'space-y-4' },
              // Render mode toggle
              h('div', null,
                h('label', { className: 'block text-sm font-medium mb-2' }, 'Render Mode'),
                h('div', { className: 'flex gap-2' },
                  h('button', {
                    onClick: () => setRenderMode('columns'),
                    className: 'flex-1 py-2 px-3 rounded text-sm font-medium transition-colors ' +
                      (renderMode === 'columns' ? 'bg-blue-600 text-white' : 'bg-gray-700 text-gray-300 hover:bg-gray-600')
                  }, 'Columns'),
                  h('button', {
                    onClick: () => setRenderMode('smooth'),
                    className: 'flex-1 py-2 px-3 rounded text-sm font-medium transition-colors ' +
                      (renderMode === 'smooth' ? 'bg-blue-600 text-white' : 'bg-gray-700 text-gray-300 hover:bg-gray-600')
                  }, 'Smooth')
                )
              ),
              // Color mode toggle
              h('div', null,
                h('label', { className: 'block text-sm font-medium mb-2' }, 'Shading'),
                h('div', { className: 'flex gap-2' },
                  h('button', {
                    onClick: () => setColorMode('greyscale'),
                    className: 'flex-1 py-2 px-3 rounded text-sm font-medium transition-colors ' +
                      (colorMode === 'greyscale' ? 'bg-blue-600 text-white' : 'bg-gray-700 text-gray-300 hover:bg-gray-600')
                  }, 'Greyscale'),
                  h('button', {
                    onClick: () => setColorMode('color'),
                    className: 'flex-1 py-2 px-3 rounded text-sm font-medium transition-colors ' +
                      (colorMode === 'color' ? 'bg-blue-600 text-white' : 'bg-gray-700 text-gray-300 hover:bg-gray-600')
                  }, 'Color')
                )
              ),
              h('div', null,
                h('label', { className: 'block text-sm font-medium mb-2' }, 'Height Scale: ' + heightScale.toFixed(1) + 'mm'),
                h('input', {
                  type: 'range',
                  min: '1',
                  max: '50',
                  step: '0.5',
                  value: heightScale,
                  onChange: (e) => setHeightScale(parseFloat(e.target.value)),
                  disabled: !imageData
                })
              ),
              h('div', null,
                h('label', { className: 'block text-sm font-medium mb-2' }, 'Base Thickness: ' + baseThickness.toFixed(1) + 'mm'),
                h('input', {
                  type: 'range',
                  min: '0.5',
                  max: '10',
                  step: '0.5',
                  value: baseThickness,
                  onChange: (e) => setBaseThickness(parseFloat(e.target.value)),
                  disabled: !imageData
                })
              ),
              h('div', null,
                h('label', { className: 'block text-sm font-medium mb-2' },
                  'Resolution: ' + resolution + 'px (' +
                  (renderMode === 'columns'
                    ? (resolution * resolution * 12 / 1000).toFixed(1) + 'k tri, ' + (resolution * resolution).toLocaleString() + ' cols'
                    : (resolution * resolution * 2 / 1000).toFixed(1) + 'k tri') + ')'
                ),
                h('input', {
                  type: 'range',
                  min: '10',
                  max: renderMode === 'columns' ? '150' : '300',
                  step: renderMode === 'columns' ? '5' : '10',
                  value: resolution,
                  onChange: (e) => setResolution(parseInt(e.target.value)),
                  disabled: !image
                })
              ),
              h('div', null,
                h('label', { className: 'block text-sm font-medium mb-2' }, 'Physical Width: ' + physicalWidth + 'mm'),
                h('input', {
                  type: 'number',
                  min: '10',
                  max: '500',
                  value: physicalWidth,
                  onChange: (e) => setPhysicalWidth(parseFloat(e.target.value) || 100),
                  className: 'w-full bg-gray-700 rounded px-3 py-2',
                  disabled: !imageData
                })
              ),
              h('div', null,
                h('label', { className: 'block text-sm font-medium mb-2' }, 'Physical Depth: ' + physicalDepth + 'mm'),
                h('input', {
                  type: 'number',
                  min: '10',
                  max: '500',
                  value: physicalDepth,
                  onChange: (e) => setPhysicalDepth(parseFloat(e.target.value) || 100),
                  className: 'w-full bg-gray-700 rounded px-3 py-2',
                  disabled: !imageData
                })
              ),
              h('div', { className: 'flex items-center space-x-2' },
                h('input', {
                  type: 'checkbox',
                  id: 'invert',
                  checked: invertHeight,
                  onChange: (e) => setInvertHeight(e.target.checked),
                  className: 'w-4 h-4',
                  disabled: !imageData
                }),
                h('label', { htmlFor: 'invert', className: 'text-sm font-medium' }, 'Invert Height (dark = higher)')
              )
            )
          ),

          // Export
          h('div', { className: 'bg-gray-800 rounded-lg p-6' },
            h('h2', { className: 'text-xl font-semibold mb-4' }, '3. Export STL'),
            h('button', {
              onClick: generateSTL,
              disabled: !imageData || processing,
              className: 'w-full bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white font-semibold py-3 px-6 rounded transition-colors'
            }, processing ? 'Generating...' : 'Download STL File'),
            imageData && h('p', { className: 'text-xs text-gray-400 mt-2 text-center' },
              physicalWidth + '×' + physicalDepth + '×' + (heightScale + baseThickness).toFixed(1) + 'mm'
            )
          )
        ),

        // 3D Preview
        h('div', { className: 'lg:col-span-2' },
          h('div', { className: 'bg-gray-800 rounded-lg p-6' },
            h('h2', { className: 'text-xl font-semibold mb-4' }, '3D Preview'),
            h('div', { className: 'relative' },
                h('div', {
                  ref: containerRef,
                  className: 'h-[600px] rounded overflow-hidden border border-gray-700 bg-gray-900'
                }),
                !imageData && h('div', { className: 'absolute inset-0 flex items-center justify-center border-2 border-dashed border-gray-600 rounded bg-gray-900' },
                  h('p', { className: 'text-gray-500' }, 'Upload an image to see 3D preview')
                ),
                imageData && !sceneReady && h('div', { className: 'absolute inset-0 flex items-center justify-center bg-gray-900 bg-opacity-75' },
                  h('p', { className: 'text-gray-400' }, 'Initializing 3D renderer...')
                )
              ),
            imageData && h('p', { className: 'text-sm text-gray-400 mt-2' },
              'Drag to orbit, scroll to zoom, right-drag to pan. ' + (invertHeight ? 'Darker = higher' : 'Lighter = higher')
            )
          )
        )
      ),

      h('canvas', { ref: canvasRef, style: { display: 'none' } })
    )
  );
}

// Render
const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(React.createElement(HeightmapToSTL));
console.log('App rendered');
