import React, { useRef, useMemo, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { EffectComposer, Bloom, Vignette, Noise, ChromaticAberration, SMAA } from '@react-three/postprocessing';
import * as THREE from 'three';
import { useStore } from '../store';
import { Ornament } from './Ornament';
import { AppState } from '../types';

// Custom Float Implementation
const Float = ({ children, speed = 1, rotationIntensity = 1, floatIntensity = 1, floatingRange = [-0.1, 0.1], ...props }: any) => {
  const ref = useRef<THREE.Group>(null);
  const offset = useRef(Math.random() * 100);
  useFrame((state) => {
    if (ref.current) {
      const t = state.clock.elapsedTime * speed + offset.current;
      ref.current.position.y = THREE.MathUtils.mapLinear(Math.sin(t), -1, 1, floatingRange[0], floatingRange[1]) * floatIntensity;
      ref.current.rotation.x = Math.sin(t) * rotationIntensity * 0.1;
      ref.current.rotation.z = Math.cos(t) * rotationIntensity * 0.1;
    }
  });
  return <group ref={ref} {...props}>{children}</group>;
};

// Simplified Particles Implementation with Twinkle
const Particles = ({ count = 100, scale = 10, size = 1, speed = 1, opacity = 1, color }: any) => {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const [dummy] = useState(() => new THREE.Object3D());
  const [particles] = useState(() => {
      const p = [];
      for(let i=0; i<count; i++) {
        p.push({
          position: new THREE.Vector3((Math.random()-0.5)*scale, (Math.random()-0.5)*scale, (Math.random()-0.5)*scale),
          speed: Math.random() * speed + 0.2,
          phase: Math.random() * Math.PI * 2,
          scaleBase: Math.random() * 0.5 + 0.5
        });
      }
      return p;
  });

  useFrame((state) => {
      if (!mesh.current) return;
      particles.forEach((particle, i) => {
          const t = state.clock.elapsedTime * particle.speed + particle.phase;
          // Twinkle effect: vary scale
          const s = (Math.sin(t * 2) * 0.3 + 0.7) * particle.scaleBase; 
          
          dummy.position.copy(particle.position);
          dummy.position.y += Math.sin(t) * 0.02; // Slight float
          dummy.scale.setScalar(s);
          dummy.updateMatrix();
          mesh.current!.setMatrixAt(i, dummy.matrix);
      });
      mesh.current.instanceMatrix.needsUpdate = true;
  });

  return (
      <instancedMesh ref={mesh} args={[undefined, undefined, count]}>
          <dodecahedronGeometry args={[size * 0.08, 0]} />
          <meshBasicMaterial color={color} transparent opacity={opacity} blending={THREE.AdditiveBlending} depthWrite={false} />
      </instancedMesh>
  );
};

// Exquisite 5-Pointed Star Component
const StarTopper = () => {
  const meshRef = useRef<THREE.Mesh>(null);

  // Generate the Star Shape
  const { shape, extrudeSettings } = useMemo(() => {
    const s = new THREE.Shape();
    const points = 5;
    const outerRadius = 0.55; 
    const innerRadius = 0.25; 
    
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 === 0 ? outerRadius : innerRadius;
      const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) s.moveTo(x, y);
      else s.lineTo(x, y);
    }
    s.closePath();

    const settings = {
      steps: 1,
      depth: 0.12,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 8, 
    };

    return { shape: s, extrudeSettings: settings };
  }, []);

  useFrame((state, delta) => {
    if (meshRef.current) {
      meshRef.current.rotation.y += delta * 0.4;
    }
  });

  return (
    // Adjusted Position for Taller Tree (approx height is 11, centered at -5..6)
    <group position={[0, 6.2, 0]}>
        <mesh ref={meshRef} castShadow receiveShadow>
          <extrudeGeometry args={[shape, extrudeSettings]} />
          {/* Diamond/Crystal like material for the star */}
          <meshPhysicalMaterial 
            color="#FFD700" 
            emissive="#FFAB00"
            emissiveIntensity={0.5}
            metalness={1.0} 
            roughness={0.05}
            transmission={0.2}
            thickness={2}
            clearcoat={1.0}
            envMapIntensity={3.0}
          />
        </mesh>
        
        {/* Core Light */}
        <pointLight intensity={3} color="#FFD700" distance={8} decay={2} />
        
        {/* Halo Particles */}
        <Particles count={30} scale={2.5} size={0.5} speed={0.5} opacity={0.6} color="#FFE0B2" />
    </group>
  );
};

export const Scene: React.FC = () => {
  const ornaments = useStore((s) => s.ornaments);
  const sceneRotation = useStore((s) => s.sceneRotation);
  const appState = useStore((s) => s.appState);
  const gesture = useStore((s) => s.gesture);
  const groupRef = useRef<THREE.Group>(null);

  useFrame((state, delta) => {
    // 1. Scene Rotation based on Gesture Position & State
    if (groupRef.current) {
      const targetPitch = sceneRotation[0] * Math.PI * 0.35; // X-axis rotation (Up/Down)
      const targetYaw = sceneRotation[1] * Math.PI * 0.35;   // Y-axis rotation (Left/Right)

      // Pitch is always controlled by hand (or 0 default) to allow looking up/down
      groupRef.current.rotation.x = THREE.MathUtils.lerp(groupRef.current.rotation.x, targetPitch, delta * 2.5);

      if (appState === AppState.SCATTER) {
         // SCATTER MODE: 
         // Automatically rotate clockwise slowly to help user grab photos.
         // We ignore the hand's Yaw control here to allow the carousel effect.
         groupRef.current.rotation.y -= delta * 0.15;
      } else {
         // TREE / ZOOM MODE:
         if (gesture.isDetected) {
            // Hand controls rotation directly
            groupRef.current.rotation.y = THREE.MathUtils.lerp(groupRef.current.rotation.y, targetYaw, delta * 2.5);
         } else {
            // Idle auto-spin when no hand detected
            groupRef.current.rotation.y += delta * 0.08;
         }
      }
    }

    // 2. Camera Zoom based on Hand Proximity (Hand Size)
    // Rule: Hand Closer (Larger Size) -> Zoom Out (Increase Z)
    // Rule: Hand Further (Smaller Size) -> Zoom In (Decrease Z)
    const defaultZ = 14;
    let targetZ = defaultZ;

    if (gesture.isDetected && appState !== AppState.PHOTO_ZOOM) {
        // Normalize Hand Size (Approx 0.05 to 0.4)
        // Map 0.05 (Far) -> 10 (Close Zoom)
        // Map 0.35 (Close) -> 24 (Far Zoom)
        const size = THREE.MathUtils.clamp(gesture.handSize, 0.05, 0.35);
        targetZ = THREE.MathUtils.mapLinear(size, 0.05, 0.35, 10, 24);
    } else if (appState === AppState.PHOTO_ZOOM) {
        targetZ = 14; // Reset for photo zoom which handles its own ornament Z
    }
    
    // Smooth Camera Movement
    state.camera.position.z = THREE.MathUtils.lerp(state.camera.position.z, targetZ, delta * 1.5);
  });

  return (
    <>
      <color attach="background" args={['#010204']} />
      
      {/* Deep Atmosphere Fog */}
      <fogExp2 attach="fog" args={['#010204', 0.03]} />

      {/* Basic Ambient Light (Fallback for missing HDRI) */}
      <ambientLight intensity={0.4} />

      {/* Dramatic Lighting */}
      <group>
        {/* Warm Main Light - Shifted slightly to enhance gold reflections */}
        <spotLight 
            position={[10, 12, 10]} 
            angle={0.4} 
            penumbra={0.5} 
            intensity={180} 
            color="#ffeebb" 
            castShadow 
            shadow-bias={-0.0001}
            shadow-mapSize={[2048, 2048]}
        />
        {/* Cold Rim Light (Moonlight) */}
        <spotLight position={[-10, 8, -5]} angle={0.5} penumbra={1} intensity={100} color="#88ccff" />
        {/* Warm Fill from bottom (Glow from the tree heart) */}
        <pointLight position={[0, -5, 2]} intensity={40} color="#ffaa00" decay={2} />
      </group>

      {/* Cinematic Post Processing - Clean & Crisp */}
      <EffectComposer disableNormalPass multisampling={0}>
        <SMAA />
        {/* No DepthOfField */}
        <Bloom 
            luminanceThreshold={1.1} 
            mipmapBlur 
            intensity={0.35} 
            radius={0.5} 
            levels={9}
        />
        <ChromaticAberration offset={[new THREE.Vector2(0.0005, 0.0005)]} radialModulation={false} modulationOffset={0} />
        <Noise opacity={0.015} /> 
        <Vignette eskil={false} offset={0.1} darkness={0.5} />
      </EffectComposer>

      {/* Background Ambience */}
      <Particles count={2000} scale={60} size={0.5} opacity={0.4} color="#FFFFFF" />
      
      {/* Foreground Floating Particles (Snow/Magic Dust) */}
      <Particles 
        count={appState === AppState.TREE ? 200 : 800} 
        scale={appState === AppState.TREE ? 14 : 25} 
        size={0.2} 
        speed={0.4}
        opacity={0.8} 
        color="#E0F7FA" 
      />

      <group ref={groupRef}>
         <Float 
            speed={appState === AppState.TREE ? 0.8 : 2} 
            rotationIntensity={appState === AppState.TREE ? 0.2 : 0.8} 
            floatIntensity={0.8}
            floatingRange={[-0.1, 0.1]}
         >
          {ornaments.map((ornament) => (
            <Ornament key={ornament.id} data={ornament} />
          ))}
          
          <group scale={appState === AppState.TREE ? 1 : 0.8} visible={appState !== AppState.PHOTO_ZOOM}>
             <StarTopper />
          </group>
         </Float>
      </group>
    </>
  );
};