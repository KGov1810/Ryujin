import * as THREE from 'three';

THREE.DefaultLoadingManager.setURLModifier((url) => new URL(url, self.name).href);
