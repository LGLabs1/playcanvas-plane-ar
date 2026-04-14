(function () {
  const canvas = document.getElementById('application-canvas');

  const elStatus = document.getElementById('status');
  const btnStartAr = document.getElementById('startAr');
  const btnToggleSpin = document.getElementById('toggleSpin');
  const btnToggleBounce = document.getElementById('toggleBounce');
  const btnChangeColor = document.getElementById('changeColor');

  function setStatus(msg) {
    elStatus.textContent = msg;
  }

  function setControlsEnabled(enabled) {
    btnToggleSpin.disabled = !enabled;
    btnToggleBounce.disabled = !enabled;
    btnChangeColor.disabled = !enabled;
  }

  const app = new pc.Application(canvas, {
    mouse: new pc.Mouse(canvas),
    touch: new pc.TouchDevice(canvas)
  });

  app.setCanvasFillMode(pc.FILLMODE_FILL_WINDOW);
  app.setCanvasResolution(pc.RESOLUTION_AUTO);
  window.addEventListener('resize', () => app.resizeCanvas());

  app.scene.ambientLight = new pc.Color(0.6, 0.6, 0.65);

  const light = new pc.Entity('light');
  light.addComponent('light', {
    type: 'directional',
    intensity: 1.2,
    castShadows: false
  });
  light.setLocalEulerAngles(45, 35, 0);
  app.root.addChild(light);

  const camera = new pc.Entity('camera');
  camera.addComponent('camera', {
    clearColor: new pc.Color(0, 0, 0, 0)
  });
  app.root.addChild(camera);

  const content = new pc.Entity('content');
  content.addComponent('model', { type: 'box' });
  content.setLocalScale(0.15, 0.15, 0.15);
  app.root.addChild(content);

  const contentMat = new pc.StandardMaterial();
  contentMat.diffuse = new pc.Color(0.2, 0.85, 0.65);
  contentMat.metalness = 0.0;
  contentMat.gloss = 0.4;
  contentMat.update();
  content.model.material = contentMat;

  const reticle = new pc.Entity('reticle');
  reticle.addComponent('model', { type: 'cylinder' });
  reticle.setLocalScale(0.12, 0.002, 0.12);
  app.root.addChild(reticle);

  const reticleMat = new pc.StandardMaterial();
  reticleMat.diffuse = new pc.Color(0.95, 0.95, 1.0);
  reticleMat.emissive = new pc.Color(0.2, 0.4, 1.0);
  reticleMat.opacity = 0.85;
  reticleMat.blendType = pc.BLEND_NORMAL;
  reticleMat.update();
  reticle.model.material = reticleMat;

  reticle.enabled = false;
  content.enabled = false;

  let spinEnabled = false;
  let bounceEnabled = false;
  let hitTestSource = null;
  let lastHitPosition = null;
  let lastHitRotation = null;
  let baseY = 0;

  function randomizeColor() {
    const c = new pc.Color(Math.random(), Math.random(), Math.random());
    contentMat.diffuse = c;
    contentMat.update();
  }

  btnToggleSpin.addEventListener('click', () => {
    spinEnabled = !spinEnabled;
    btnToggleSpin.textContent = `Spin: ${spinEnabled ? 'On' : 'Off'}`;
  });

  btnToggleBounce.addEventListener('click', () => {
    bounceEnabled = !bounceEnabled;
    btnToggleBounce.textContent = `Bounce: ${bounceEnabled ? 'On' : 'Off'}`;
  });

  btnChangeColor.addEventListener('click', () => {
    randomizeColor();
  });

  function placeContent(position, rotation) {
    content.enabled = true;
    content.setPosition(position);
    content.setRotation(rotation);
    baseY = content.getPosition().y;
  }

  canvas.addEventListener('pointerdown', () => {
    if (!lastHitPosition || !lastHitRotation) return;
    placeContent(lastHitPosition, lastHitRotation);
  });

  function stopHitTest() {
    if (hitTestSource) {
      hitTestSource.remove();
      hitTestSource = null;
    }
  }

  function startHitTest() {
    if (!app.xr.hitTest.supported) {
      setStatus('Hit Test not supported on this device/browser. Try Android Chrome on ARCore-supported phone.');
      return;
    }

    stopHitTest();

    app.xr.hitTest.start({
      spaceType: pc.XRSPACE_VIEWER,
      callback: (err, source) => {
        if (err) {
          setStatus('Failed to start hit testing.');
          return;
        }

        hitTestSource = source;
        setStatus('Move your phone to detect a surface...');

        hitTestSource.on('result', (position, rotation) => {
          lastHitPosition = position.clone ? position.clone() : new pc.Vec3(position.x, position.y, position.z);
          lastHitRotation = rotation.clone ? rotation.clone() : new pc.Quat(rotation.x, rotation.y, rotation.z, rotation.w);

          reticle.enabled = true;
          reticle.setPosition(position);
          reticle.setRotation(rotation);

          if (!content.enabled) {
            setStatus('Tap to place the object. Tap again to move it.');
          }
        });
      }
    });
  }

  btnStartAr.addEventListener('click', async () => {
    if (!app.xr.supported) {
      setStatus('WebXR not supported. Use Android Chrome.');
      return;
    }

    if (!app.xr.isAvailable(pc.XRTYPE_AR)) {
      setStatus('AR session not available on this device/browser.');
      return;
    }

    btnStartAr.disabled = true;
    setStatus('Starting AR...');

    try {
      await camera.camera.startXr(pc.XRTYPE_AR, pc.XRSPACE_LOCALFLOOR, {
        requiredFeatures: ['hit-test']
      });
    } catch (e) {
      setStatus('Failed to start AR: ' + e.message);
      btnStartAr.disabled = false;
      return;
    }
  });

  camera.camera.on('start', () => {
    document.getElementById('ui').style.display = 'block';
    setControlsEnabled(true);
    setStatus('AR started. Move phone to find surface...');
    startHitTest();
  });

  camera.camera.on('end', () => {
    document.getElementById('ui').style.display = 'block';
    setControlsEnabled(false);
    btnStartAr.disabled = false;
    reticle.enabled = false;
    content.enabled = false;
    lastHitPosition = null;
    lastHitRotation = null;
    stopHitTest();
    setStatus('AR ended. Tap Start AR to try again.');
  });

  app.on('update', (dt) => {
    if (content.enabled) {
      if (spinEnabled) {
        const e = content.getLocalEulerAngles();
        content.setLocalEulerAngles(e.x, e.y + dt * 90, e.z);
      }

      if (bounceEnabled) {
        const p = content.getPosition();
        p.y = baseY + Math.sin(app.time * 3) * 0.03;
        content.setPosition(p);
      }
    }
  });

  setControlsEnabled(false);
  setStatus('Ready.');
  app.start();
})();
