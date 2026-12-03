// 将生成的清单作为 Vite 依赖，换图后开发预览也能读取最新的尺寸与路径。
import assetsSource from '../../../public/html/image-assets.js?raw';

const assets = JSON.parse(
  assetsSource.slice(assetsSource.indexOf('{'), assetsSource.lastIndexOf('}') + 1),
);

export function getResponsiveImageData(sourcePath, sizes = '100vw') {
  const asset = assets[sourcePath];
  if (!asset?.variants?.length) {
    return { src: sourcePath, srcset: '', sizes, width: '', height: '' };
  }
  const variants = [...asset.variants].sort((left, right) => left.width - right.width);
  const fallback = variants.find((variant) => variant.width >= 1200) || variants.at(-1);
  return {
    src: fallback.src,
    srcset: variants.map((variant) => `${variant.src} ${variant.width}w`).join(', '),
    sizes,
    width: asset.width,
    height: asset.height,
  };
}
