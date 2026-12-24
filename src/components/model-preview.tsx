"use client";

import { createElement, useEffect, useRef, useState } from "react";
import { Box, Loader2, AlertTriangle } from "lucide-react";

/** glTF family: rendered with Google's <model-viewer>. */
const GLTF_FORMATS = new Set(["GLB", "GLTF"]);
/** Everything else we can parse in the browser with three.js loaders. */
const THREE_FORMATS = new Set(["OBJ", "STL", "PLY", "FBX", "DAE", "3MF", "3DS"]);

export function canPreviewModel(format?: string, kind: "file" | "embed" = "file") {
  if (kind === "embed") return true;
  const f = format?.toUpperCase();
  return !!f && (GLTF_FORMATS.has(f) || THREE_FORMATS.has(f));
}

const proxyUrl = (src: string, pageUrl: string) =>
  `/api/download-model?${new URLSearchParams({ url: src, page: pageUrl, inline: "1" }).toString()}`;

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="flex h-full flex-col items-center justify-center gap-1.5 px-4 text-center text-muted-foreground">{children}</div>;
}

function Loading() {
  return (
    <Centered>
      <Loader2 className="h-5 w-5 animate-spin" />
    </Centered>
  );
}

function PreviewError({ message }: { message: string }) {
  return (
    <Centered>
      <AlertTriangle className="h-5 w-5" />
      <span className="text-xs">{message}</span>
    </Centered>
  );
}

/* ── glTF / GLB via <model-viewer> ───────────────────────── */
function GltfPreview({ src, poster, pageUrl, alt }: { src: string; poster?: string; pageUrl: string; alt?: string }) {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const elRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    import("@google/model-viewer")
      .then(() => { if (!cancelled) setReady(true); })
      .catch(() => { if (!cancelled) setError("Couldn't load the 3D viewer."); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const el = elRef.current;
    if (!ready || !el) return;
    const onError = () => setError("This model couldn't be loaded (the host may block downloads, or the file is unsupported).");
    const onLoad = () => setLoaded(true);
    el.addEventListener("error", onError);
    el.addEventListener("load", onLoad);
    return () => {
      el.removeEventListener("error", onError);
      el.removeEventListener("load", onLoad);
    };
  }, [ready, src]);

  if (error) return <PreviewError message={error} />;
  if (!ready) return <Loading />;

  return (
    <div className="relative h-full w-full">
      {!loaded && (
        <div className="pointer-events-none absolute inset-0 z-10 bg-muted/60">
          <Loading />
        </div>
      )}
      {createElement("model-viewer", {
        ref: elRef,
        src: proxyUrl(src, pageUrl),
        poster,
        alt: alt || "3D model preview",
        "camera-controls": true,
        "auto-rotate": true,
        "shadow-intensity": "1",
        reveal: "auto",
        style: { width: "100%", height: "100%", background: "transparent", "--poster-color": "transparent" },
      })}
    </div>
  );
}

/* ── OBJ / STL / PLY / FBX / DAE / 3MF / 3DS via three.js ── */
function ThreePreview({ src, format, pageUrl }: { src: string; format: string; pageUrl: string }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [message, setMessage] = useState("");

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    let frame = 0;
    let cleanup = () => {};

    (async () => {
      try {
        const THREE = await import("three");
        const { OrbitControls } = await import("three/examples/jsm/controls/OrbitControls.js");

        const res = await fetch(proxyUrl(src, pageUrl));
        if (!res.ok) {
          const err = await res.json().catch(() => null);
          throw new Error(err?.error || `The server responded with ${res.status}.`);
        }
        const buffer = await res.arrayBuffer();
        if (disposed) return;

        const fmt = format.toUpperCase();
        const text = () => new TextDecoder().decode(buffer);
        const material = () => new THREE.MeshStandardMaterial({ color: 0xb8c0cc, roughness: 0.55, metalness: 0.1 });
        let object: import("three").Object3D;

        if (fmt === "OBJ") {
          const { OBJLoader } = await import("three/examples/jsm/loaders/OBJLoader.js");
          object = new OBJLoader().parse(text());
          object.traverse((c) => { if ((c as import("three").Mesh).isMesh) (c as import("three").Mesh).material = material(); });
        } else if (fmt === "STL") {
          const { STLLoader } = await import("three/examples/jsm/loaders/STLLoader.js");
          const geo = new STLLoader().parse(buffer);
          geo.computeVertexNormals();
          object = new THREE.Mesh(geo, material());
        } else if (fmt === "PLY") {
          const { PLYLoader } = await import("three/examples/jsm/loaders/PLYLoader.js");
          const geo = new PLYLoader().parse(buffer);
          // No index means a point cloud (no faces): draw points instead of a mesh
          const hasFaces = !!geo.index;
          if (hasFaces && !geo.getAttribute("normal")) geo.computeVertexNormals();
          const colored = !!geo.getAttribute("color");
          object = hasFaces
            ? new THREE.Mesh(geo, colored ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }) : material())
            : new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.01, vertexColors: colored, color: colored ? 0xffffff : 0xb8c0cc }));
        } else if (fmt === "FBX") {
          const { FBXLoader } = await import("three/examples/jsm/loaders/FBXLoader.js");
          object = new FBXLoader().parse(buffer, "");
        } else if (fmt === "DAE") {
          const { ColladaLoader } = await import("three/examples/jsm/loaders/ColladaLoader.js");
          const result = new ColladaLoader().parse(text(), "");
          if (!result) throw new Error("Couldn't parse the Collada file.");
          object = result.scene;
        } else if (fmt === "3MF") {
          const { ThreeMFLoader } = await import("three/examples/jsm/loaders/3MFLoader.js");
          object = new ThreeMFLoader().parse(buffer);
        } else if (fmt === "3DS") {
          const { TDSLoader } = await import("three/examples/jsm/loaders/TDSLoader.js");
          object = new TDSLoader().parse(buffer, "");
        } else {
          throw new Error(`No in-page preview for ${fmt}.`);
        }
        if (disposed) return;

        const scene = new THREE.Scene();
        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        host.appendChild(renderer.domElement);
        renderer.domElement.style.cssText = "width:100%;height:100%;display:block";

        scene.add(new THREE.HemisphereLight(0xffffff, 0x444455, 1.6));
        const key = new THREE.DirectionalLight(0xffffff, 2.2);
        key.position.set(3, 5, 4);
        scene.add(key);

        // Normalise: centre the model and scale it to a fixed size so any unit fits the view.
        const box = new THREE.Box3().setFromObject(object);
        if (box.isEmpty()) throw new Error("The model has no geometry to display.");
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const pivot = new THREE.Group();
        object.position.sub(center);
        pivot.add(object);
        pivot.scale.setScalar(2 / Math.max(size.x, size.y, size.z, 1e-6));
        scene.add(pivot);

        const camera = new THREE.PerspectiveCamera(40, 1, 0.01, 100);
        camera.position.set(2.2, 1.6, 3);
        const controls = new OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        controls.autoRotate = true;
        controls.autoRotateSpeed = 1.5;

        const resize = () => {
          const w = host.clientWidth || 1;
          const h = host.clientHeight || 1;
          renderer.setSize(w, h, false);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
        };
        const ro = new ResizeObserver(resize);
        ro.observe(host);
        resize();

        const tick = () => {
          frame = requestAnimationFrame(tick);
          controls.update();
          renderer.render(scene, camera);
        };
        tick();
        setStatus("ready");

        cleanup = () => {
          cancelAnimationFrame(frame);
          ro.disconnect();
          controls.dispose();
          scene.traverse((o) => {
            const m = o as import("three").Mesh;
            m.geometry?.dispose?.();
            const mat = m.material as import("three").Material | import("three").Material[] | undefined;
            (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => x.dispose());
          });
          renderer.dispose();
          renderer.domElement.remove();
        };
      } catch (e) {
        if (disposed) return;
        // A canvas may already be attached if the failure came after the renderer was created
        cancelAnimationFrame(frame);
        host.replaceChildren();
        setMessage(e instanceof Error ? e.message : "Couldn't load this model.");
        setStatus("error");
      }
    })();

    return () => {
      disposed = true;
      cleanup();
    };
  }, [src, format, pageUrl]);

  return (
    <div className="relative h-full w-full">
      <div ref={hostRef} className="h-full w-full" />
      {status === "loading" && (
        <div className="absolute inset-0 bg-muted/60"><Loading /></div>
      )}
      {status === "error" && (
        <div className="absolute inset-0 bg-muted"><PreviewError message={message} /></div>
      )}
    </div>
  );
}

/* ── Third-party viewers (Sketchfab, Matterport, ...) ───── */
function EmbedPreview({ src, title }: { src: string; title?: string }) {
  if (!/^https:\/\//i.test(src)) return <PreviewError message="Only https embeds can be previewed." />;
  return (
    <iframe
      src={src}
      title={title || "3D viewer"}
      loading="lazy"
      allow="autoplay; fullscreen; xr-spatial-tracking"
      allowFullScreen
      sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"
      referrerPolicy="no-referrer"
      className="h-full w-full border-0"
    />
  );
}

/** In-page preview for a scraped 3D model. Pick the renderer by kind and format. */
export function ModelPreview({
  src, format, kind = "file", poster, pageUrl, alt,
}: { src: string; format?: string; kind?: "file" | "embed"; poster?: string; pageUrl: string; alt?: string }) {
  if (kind === "embed") return <EmbedPreview src={src} title={alt} />;
  const f = (format ?? "").toUpperCase();
  if (GLTF_FORMATS.has(f)) return <GltfPreview src={src} poster={poster} pageUrl={pageUrl} alt={alt} />;
  if (THREE_FORMATS.has(f)) return <ThreePreview src={src} format={f} pageUrl={pageUrl} />;
  return (
    <Centered>
      <Box className="h-6 w-6" />
      <span className="text-xs">No in-page preview for {f || "this"} files. Download it to open in a 3D app.</span>
    </Centered>
  );
}
