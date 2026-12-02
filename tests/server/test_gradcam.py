"""Predictor.gradcam'in hızlı yolu (torch.autograd.grad, yalnızca aktivasyon gradyanı) eski yolla (score.backward(),
bütün parametre gradyanları) aynı haritayı vermeli. Eski yol burada referans olarak yeniden yazıldı."""
from __future__ import annotations

from pathlib import Path

import numpy as np
import pytest
import torch
from PIL import Image

IMAGES = ['data/raw/HAM10000_images_part_1/ISIC_0024317.jpg', 'data/raw/HAM10000_images_part_1/ISIC_0024459.jpg']


def _reference_cam(predictor, image, class_name, size):
    member = predictor.config['gradcam']['member']
    model = predictor.models[member]
    layer = model.get_submodule(predictor.config['gradcam']['target_layer'])
    saved = {}

    def keep(module, inputs, output):
        saved['act'] = output
        output.register_hook(lambda grad: saved.__setitem__('grad', grad))

    handle = layer.register_forward_hook(keep)
    try:
        x = predictor.transform(image).unsqueeze(0).to(predictor.device)
        with torch.enable_grad():
            score = model(x)[0, predictor.labels.index(class_name)]
            model.zero_grad()
            score.backward()
    finally:
        handle.remove()
    model.zero_grad(set_to_none=True)  # parametrelerde biriken .grad belleği serbest kalsın
    cam = torch.relu((saved['grad'].mean(dim=(2, 3), keepdim=True) * saved['act']).sum(dim=1))[0]
    cam = cam / (cam.max() + 1e-8)
    w, h = size
    return torch.nn.functional.interpolate(cam[None, None], size=(h, w), mode='bilinear',
                                           align_corners=False)[0, 0].detach().cpu().numpy()


@pytest.mark.parametrize('path', IMAGES)
@pytest.mark.parametrize('class_name', ['nv', 'mel', 'bkl'])
def test_fast_gradcam_matches_backward(server, path, class_name):
    if not Path(path).exists():
        pytest.skip('veri yok')
    service = server[1].state.derma.service
    image = Image.open(path).convert('RGB')
    with service._lock:  # test sunucusu aynı modeli kullanıyor; hook'lar çakışmasın
        fast, _ = service.predictor.gradcam(image, class_name, size=(300, 225))
        ref = _reference_cam(service.predictor, image, class_name, (300, 225))
    assert np.abs(fast - ref).max() < 1e-5
